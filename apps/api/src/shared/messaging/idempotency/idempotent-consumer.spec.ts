import type { Channel, ConsumeMessage } from 'amqplib';
import type { Knex } from 'knex';
import type { DomainEvent } from '../../events/domain-event';
import { CorrelationContext } from '../../logger/correlation-context';
import type { ModuleSchema } from '../../migrations/module-schemas';
import type { IdempotentEventStore } from './idempotent-event-store';
import { IdempotentConsumer } from './idempotent-consumer';

class InMemoryIdempotencyStore implements IdempotentEventStore {
  private readonly processed = new Set<string>();

  async processOnce(
    _schema: ModuleSchema,
    event: DomainEvent,
    process: (transaction: Knex.Transaction) => Promise<void>,
  ): Promise<boolean> {
    if (this.processed.has(event.eventId)) {
      return false;
    }
    this.processed.add(event.eventId);
    try {
      await process({} as Knex.Transaction);
    } catch (error) {
      this.processed.delete(event.eventId);
      throw error;
    }
    return true;
  }
}

class TestConsumer extends IdempotentConsumer {
  readonly handleEvent = jest.fn<Promise<void>, [DomainEvent]>();

  constructor(
    store: IdempotentEventStore,
    acknowledger: Pick<Channel, 'ack' | 'nack'>,
    logger: { error: jest.Mock },
  ) {
    super('catalog', store, acknowledger, new CorrelationContext(), logger);
  }

  protected async handle(event: DomainEvent): Promise<void> {
    await this.handleEvent(event);
  }
}

describe('IdempotentConsumer', () => {
  it('processes a duplicate event once and acknowledges both deliveries', async () => {
    const event: DomainEvent = {
      eventId: '37c22e4b-cf4a-4fef-ae45-50c685d0f250',
      occurredAt: '2026-01-01T00:00:00.000Z',
      correlationId: 'request-1',
      version: 1,
      eventType: 'ProductCreated',
      payload: { productId: 'product-1' },
    };
    const acknowledger = {
      ack: jest.fn(),
      nack: jest.fn(),
    };
    const consumer = new TestConsumer(
      new InMemoryIdempotencyStore(),
      acknowledger,
      { error: jest.fn() },
    );
    const message = {
      content: Buffer.from(JSON.stringify(event)),
    } as ConsumeMessage;

    await consumer.consume(message);
    await consumer.consume(message);

    expect(consumer.handleEvent).toHaveBeenCalledTimes(1);
    expect(acknowledger.ack).toHaveBeenCalledTimes(2);
    expect(acknowledger.nack).not.toHaveBeenCalled();
  });
});
