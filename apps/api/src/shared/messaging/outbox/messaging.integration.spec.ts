import 'ts-node/register';
import {
  RabbitMQContainer,
  type StartedRabbitMQContainer,
} from '@testcontainers/rabbitmq';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { connect, type Channel, type ChannelModel } from 'amqplib';
import type { Knex } from 'knex';
import knexFactory from 'knex';
import type { DomainEvent } from '../../events/domain-event';
import { CorrelationContext } from '../../logger/correlation-context';
import { StructuredLogger } from '../../logger/structured-logger';
import { runModuleMigrations } from '../../migrations/run-migrations';
import { IdempotentConsumer } from '../idempotency/idempotent-consumer';
import { KnexIdempotentEventStore } from '../idempotency/knex-idempotent-event-store';
import { KnexOutboxStore } from './knex-outbox-store';
import { OutboxRelay } from './outbox-relay';
import { OutboxWriter } from './outbox-writer';
import { RabbitEventPublisher } from './rabbit-event-publisher';
import type { EventPublisher } from './outbox.types';

jest.setTimeout(300_000);

const RABBIT_USER = 'integration-user';
const RABBIT_PASSWORD = 'integration-password';

function rabbitUrl(container: StartedRabbitMQContainer): string {
  const url = new URL(container.getAmqpUrl());
  url.username = RABBIT_USER;
  url.password = RABBIT_PASSWORD;
  return url.toString();
}

class UnavailableThenRabbitPublisher implements EventPublisher {
  constructor(private rabbit: EventPublisher) {}

  restoreRabbit(publisher: EventPublisher): void {
    this.rabbit = publisher;
  }

  async publish(event: DomainEvent): Promise<void> {
    await this.rabbit.publish(event);
  }
}

class DatabaseEffectConsumer extends IdempotentConsumer {
  constructor(
    store: KnexIdempotentEventStore,
    acknowledger: Pick<Channel, 'ack' | 'nack'>,
    logger: StructuredLogger,
  ) {
    super('loyalty', store, acknowledger, new CorrelationContext(), logger);
  }

  protected async handle(
    event: DomainEvent,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction.withSchema('loyalty').table('consumer_effects').insert({
      event_id: event.eventId,
    });
  }
}

describe('PostgreSQL and RabbitMQ messaging infrastructure', () => {
  let postgres: StartedPostgreSqlContainer | undefined;
  let rabbit: StartedRabbitMQContainer | undefined;
  let knex: Knex | undefined;
  let observerConnection: ChannelModel | undefined;
  let observerChannel: Channel | undefined;
  let queueName: string;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('ecom')
      .withUsername('integration-user')
      .withPassword('integration-password')
      .withStartupTimeout(180_000)
      .start();
    knex = knexFactory({
      client: 'pg',
      connection: postgres.getConnectionUri(),
    });
    await runModuleMigrations(knex);
    await knex.schema
      .withSchema('loyalty')
      .createTable('consumer_effects', (table) => {
        table.uuid('event_id').primary();
      });

    rabbit = await new RabbitMQContainer('rabbitmq:4-management-alpine')
      .withEnvironment({
        RABBITMQ_DEFAULT_USER: RABBIT_USER,
        RABBITMQ_DEFAULT_PASS: RABBIT_PASSWORD,
      })
      .withStartupTimeout(180_000)
      .start();
    await createObserverQueue();
  });

  afterAll(async () => {
    try {
      await observerChannel?.close();
    } catch {
      // Connection may already be closed when the broker is restarted.
    }
    try {
      await observerConnection?.close();
    } catch {
      // Connection may already be closed when the broker is restarted.
    }
    await knex?.destroy();
    await rabbit?.stop();
    await postgres?.stop();
  });

  it('retains failed publishes in outbox and handles duplicate deliveries once', async () => {
    if (!knex || !rabbit || !observerChannel) {
      throw new Error('Integration test infrastructure did not start');
    }

    const event: DomainEvent = {
      eventId: '37c22e4b-cf4a-4fef-ae45-50c685d0f250',
      occurredAt: new Date().toISOString(),
      correlationId: 'integration-correlation',
      version: 1,
      eventType: 'ProductCreated',
      payload: { productId: 'product-1' },
    };
    await knex.transaction((transaction) =>
      new OutboxWriter().append(transaction, 'catalog', event),
    );

    const logger = new StructuredLogger(new CorrelationContext());
    const store = new KnexOutboxStore(knex);
    const recoverablePublisher = new UnavailableThenRabbitPublisher(
      new RabbitEventPublisher(rabbitUrl(rabbit), logger),
    );
    const relay = new OutboxRelay(
      store,
      recoverablePublisher,
      new CorrelationContext(),
      logger,
      { baseBackoffMs: 1 },
    );

    await closeObserver();
    await rabbit.stop();
    rabbit = undefined;

    await expect(relay.publishPending('catalog')).resolves.toBe(0);
    const pending = await knex
      .withSchema('catalog')
      .table('outbox')
      .where({ event_id: event.eventId })
      .first();
    expect(pending?.published_at).toBeNull();
    expect(pending?.attempts).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 10));
    rabbit = await new RabbitMQContainer('rabbitmq:4-management-alpine')
      .withEnvironment({
        RABBITMQ_DEFAULT_USER: RABBIT_USER,
        RABBITMQ_DEFAULT_PASS: RABBIT_PASSWORD,
      })
      .withStartupTimeout(180_000)
      .start();
    await createObserverQueue();
    const publisher = new RabbitEventPublisher(rabbitUrl(rabbit), logger);
    recoverablePublisher.restoreRabbit(publisher);

    await expect(relay.publishPending('catalog')).resolves.toBe(1);
    await publisher.close();

    const published = await knex
      .withSchema('catalog')
      .table('outbox')
      .where({ event_id: event.eventId })
      .first();
    expect(published?.published_at).not.toBeNull();

    if (!observerChannel) {
      throw new Error('RabbitMQ observer channel was not restored');
    }
    const delivery = await observerChannel.get(queueName, { noAck: false });
    if (delivery === false) {
      throw new Error('RabbitMQ did not deliver the outbox event');
    }

    const acknowledger = {
      ack: jest.fn(),
      nack: jest.fn(),
    };
    const consumer = new DatabaseEffectConsumer(
      new KnexIdempotentEventStore(knex),
      acknowledger,
      logger,
    );
    try {
      await consumer.consume(delivery);
      await consumer.consume(delivery);
    } finally {
      observerChannel.ack(delivery);
    }

    const effects = await knex
      .withSchema('loyalty')
      .table('consumer_effects')
      .where({ event_id: event.eventId });
    const processed = await knex
      .withSchema('loyalty')
      .table('processed_events')
      .where({ event_id: event.eventId });
    expect(effects).toHaveLength(1);
    expect(processed).toHaveLength(1);
    expect(acknowledger.ack).toHaveBeenCalledTimes(2);
    expect(acknowledger.nack).not.toHaveBeenCalled();
  });

  async function createObserverQueue(): Promise<void> {
    if (!rabbit) {
      throw new Error('RabbitMQ container is unavailable');
    }
    observerConnection = await connect(rabbitUrl(rabbit));
    observerConnection.on('error', () => undefined);
    observerChannel = await observerConnection.createChannel();
    observerChannel.on('error', () => undefined);
    await observerChannel.assertExchange('domain.events', 'topic', {
      durable: true,
    });
    const queue = await observerChannel.assertQueue('', { exclusive: true });
    queueName = queue.queue;
    await observerChannel.bindQueue(
      queueName,
      'domain.events',
      'ProductCreated',
    );
  }

  async function closeObserver(): Promise<void> {
    await observerChannel?.close();
    observerChannel = undefined;
    await observerConnection?.close();
    observerConnection = undefined;
  }
});
