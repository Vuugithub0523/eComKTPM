import type { Channel } from 'amqplib';
import type { ConsumeMessage } from 'amqplib';
import type { Knex } from 'knex';
import type { LoggerService } from '@nestjs/common';
import type { DomainEvent } from '../../events/domain-event';
import { CorrelationContext } from '../../logger/correlation-context';
import type { ModuleSchema } from '../../migrations/module-schemas';
import type { IdempotentEventStore } from './idempotent-event-store';

type EventAcknowledger = Pick<Channel, 'ack' | 'nack'>;

function decodeEvent(content: Buffer): DomainEvent {
  const parsed: unknown = JSON.parse(content.toString('utf8'));
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('RabbitMQ message must contain a domain event object');
  }

  const event = parsed as Partial<DomainEvent>;
  if (
    typeof event.eventId !== 'string' ||
    typeof event.eventType !== 'string' ||
    typeof event.occurredAt !== 'string' ||
    typeof event.correlationId !== 'string' ||
    !Number.isInteger(event.version) ||
    typeof event.payload !== 'object' ||
    event.payload === null
  ) {
    throw new Error('RabbitMQ message has an invalid domain event envelope');
  }

  return event as DomainEvent;
}

export abstract class IdempotentConsumer {
  protected constructor(
    private readonly schema: ModuleSchema,
    private readonly store: IdempotentEventStore,
    private readonly acknowledger: EventAcknowledger,
    private readonly correlation: CorrelationContext,
    private readonly logger: Pick<LoggerService, 'error'>,
  ) {}

  async consume(message: ConsumeMessage): Promise<void> {
    let event: DomainEvent;
    try {
      event = decodeEvent(message.content);
    } catch (error) {
      this.acknowledger.nack(message, false, false);
      this.logger.error('Invalid domain event rejected', error);
      throw error;
    }

    try {
      await this.correlation.run(event.correlationId, async () => {
        await this.store.processOnce(this.schema, event, (transaction) =>
          this.handle(event, transaction),
        );
        this.acknowledger.ack(message);
      });
    } catch (error) {
      this.acknowledger.nack(message, false, true);
      this.logger.error(
        'Idempotent event processing failed; message requeued',
        error,
      );
      throw error;
    }
  }

  protected abstract handle(
    event: DomainEvent,
    transaction: Knex.Transaction,
  ): Promise<void>;
}
