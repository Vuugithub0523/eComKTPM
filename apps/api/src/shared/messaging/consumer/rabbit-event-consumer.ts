import { connect, type Channel, type ChannelModel } from 'amqplib';
import type { Knex } from 'knex';
import type { DomainEvent } from '../../events/domain-event';
import type { StructuredLogger } from '../../logger/structured-logger';
import type { CorrelationContext } from '../../logger/correlation-context';
import type { ModuleSchema } from '../../migrations/module-schemas';
import { IdempotentConsumer } from '../idempotency/idempotent-consumer';
import { KnexIdempotentEventStore } from '../idempotency/knex-idempotent-event-store';

const EXCHANGE_NAME = 'domain.events';
const RETRY_DELAY_MS = 5_000;

export type EventRoute = Readonly<{
  queue: string;
  eventTypes: readonly string[];
  schema: ModuleSchema;
  handle: (event: DomainEvent, transaction: Knex.Transaction) => Promise<void>;
}>;

class RoutedConsumer extends IdempotentConsumer {
  constructor(
    schema: ModuleSchema,
    store: KnexIdempotentEventStore,
    channel: Channel,
    correlation: CorrelationContext,
    logger: StructuredLogger,
    private readonly handler: EventRoute['handle'],
  ) {
    super(schema, store, channel, correlation, logger);
  }

  protected handle(
    event: DomainEvent,
    transaction: Knex.Transaction,
  ): Promise<void> {
    return this.handler(event, transaction);
  }
}

/**
 * Subscribes module routes to the domain event exchange. Each route owns a
 * durable queue and records processed event IDs in its module schema.
 */
export class RabbitEventConsumer {
  private connection: ChannelModel | undefined;
  private channel: Channel | undefined;
  private retryTimer: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(
    private readonly url: string,
    private readonly knex: Knex,
    private readonly correlation: CorrelationContext,
    private readonly logger: StructuredLogger,
    private readonly routes: readonly EventRoute[],
  ) {}

  async start(): Promise<void> {
    if (this.stopped || this.channel) {
      return;
    }
    try {
      const connection = await connect(this.url);
      connection.on('error', (error: Error) => {
        this.logger.error('RabbitMQ consumer connection error', error);
      });
      connection.once('close', () => {
        if (this.connection === connection && !this.stopped) {
          this.channel = undefined;
          this.connection = undefined;
          this.scheduleRetry();
        }
      });

      const channel = await connection.createChannel();
      channel.on('error', (error: Error) => {
        this.logger.error('RabbitMQ consumer channel error', error);
      });
      channel.once('close', () => {
        if (this.channel === channel && !this.stopped) {
          this.channel = undefined;
          this.scheduleRetry();
        }
      });

      await channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
      const store = new KnexIdempotentEventStore(this.knex);
      for (const route of this.routes) {
        await channel.assertQueue(route.queue, { durable: true });
        for (const eventType of route.eventTypes) {
          await channel.bindQueue(route.queue, EXCHANGE_NAME, eventType);
        }
        await channel.consume(
          route.queue,
          (message) => {
            if (!message) {
              return;
            }
            const consumer = new RoutedConsumer(
              route.schema,
              store,
              channel,
              this.correlation,
              this.logger,
              route.handle,
            );
            void consumer.consume(message).catch(() => undefined);
          },
          { noAck: false },
        );
      }

      this.connection = connection;
      this.channel = channel;
      this.logger.log(
        `Subscribed queues: ${this.routes.map((route) => route.queue).join(', ')}`,
      );
    } catch (error) {
      this.logger.error(
        'RabbitMQ consumer could not start; retrying in 5 seconds',
        error,
      );
      this.scheduleRetry();
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
    const channel = this.channel;
    const connection = this.connection;
    this.channel = undefined;
    this.connection = undefined;
    try {
      await channel?.close();
    } catch {
      // The channel may already be closed after a broker disconnect.
    }
    try {
      await connection?.close();
    } catch {
      // The connection may already be closed after a broker disconnect.
    }
  }

  private scheduleRetry(): void {
    if (this.retryTimer || this.stopped) {
      return;
    }
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      if (!this.stopped && !this.channel) {
        void this.start();
      }
    }, RETRY_DELAY_MS);
    this.retryTimer.unref();
  }
}
