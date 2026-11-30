import { connect, type ChannelModel, type ConfirmChannel } from 'amqplib';
import type { LoggerService } from '@nestjs/common';
import type { DomainEvent } from '../../events/domain-event';
import type { EventPublisher } from './outbox.types';

const EXCHANGE_NAME = 'domain.events';

export class RabbitEventPublisher implements EventPublisher {
  private connection: ChannelModel | undefined;
  private channel: ConfirmChannel | undefined;
  private opening: Promise<ConfirmChannel> | undefined;

  constructor(
    private readonly url: string,
    private readonly logger: Pick<LoggerService, 'error'>,
  ) {}

  async publish(event: DomainEvent): Promise<void> {
    const channel = await this.getChannel();
    const accepted = channel.publish(
      EXCHANGE_NAME,
      event.eventType,
      Buffer.from(JSON.stringify(event)),
      {
        contentType: 'application/json',
        persistent: true,
        messageId: event.eventId,
        correlationId: event.correlationId,
        type: event.eventType,
        timestamp: Date.parse(event.occurredAt),
      },
    );

    if (!accepted) {
      await this.waitForDrain(channel);
    }
    await channel.waitForConfirms();
  }

  async close(): Promise<void> {
    const connection = this.connection;
    this.channel = undefined;
    this.connection = undefined;
    if (connection) {
      await connection.close();
    }
  }

  private async getChannel(): Promise<ConfirmChannel> {
    if (this.channel) {
      return this.channel;
    }
    if (!this.opening) {
      this.opening = this.openChannel();
    }

    try {
      return await this.opening;
    } finally {
      this.opening = undefined;
    }
  }

  private async openChannel(): Promise<ConfirmChannel> {
    const connection = await connect(this.url);
    connection.on('error', (error: Error) => {
      this.logger.error('RabbitMQ connection error', error);
    });
    connection.once('close', () => {
      if (this.connection === connection) {
        this.connection = undefined;
        this.channel = undefined;
      }
    });

    const channel = await connection.createConfirmChannel();
    channel.on('error', (error: Error) => {
      this.logger.error('RabbitMQ channel error', error);
    });
    channel.once('close', () => {
      if (this.channel === channel) {
        this.channel = undefined;
        this.connection = undefined;
      }
    });

    this.connection = connection;
    this.channel = channel;

    try {
      await channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
    } catch (error) {
      await connection.close();
      throw error;
    }

    return channel;
  }

  private async waitForDrain(channel: ConfirmChannel): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const cleanup = (): void => {
        channel.off('drain', onDrain);
        channel.off('close', onClose);
        channel.off('error', onError);
      };
      const onDrain = (): void => {
        cleanup();
        resolve();
      };
      const onClose = (): void => {
        cleanup();
        reject(new Error('RabbitMQ channel closed before draining'));
      };
      const onError = (error: Error): void => {
        cleanup();
        reject(error);
      };

      channel.once('drain', onDrain);
      channel.once('close', onClose);
      channel.once('error', onError);
    });
  }
}
