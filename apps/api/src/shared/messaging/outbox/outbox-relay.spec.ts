import { CorrelationContext } from '../../logger/correlation-context';
import type { ModuleSchema } from '../../migrations/module-schemas';
import type { EventPublisher, OutboxRecord, OutboxStore } from './outbox.types';
import { OutboxRelay } from './outbox-relay';

class InMemoryOutbox implements OutboxStore {
  attempts = 0;
  published = false;

  constructor(private readonly record: OutboxRecord) {}

  async claimBatch(): Promise<OutboxRecord[]> {
    return this.published ? [] : [{ ...this.record, attempts: this.attempts }];
  }

  async markPublished(): Promise<void> {
    this.published = true;
  }

  async scheduleRetry(
    _schema: ModuleSchema,
    _eventId: string,
    attempts: number,
  ): Promise<void> {
    this.attempts = attempts;
  }
}

describe('OutboxRelay', () => {
  it('keeps an event pending when RabbitMQ publish fails and publishes it on retry', async () => {
    const event = {
      eventId: '37c22e4b-cf4a-4fef-ae45-50c685d0f250',
      occurredAt: '2026-01-01T00:00:00.000Z',
      correlationId: 'request-1',
      version: 1,
      eventType: 'ProductCreated',
      payload: { productId: 'product-1' },
    } as const;
    const store = new InMemoryOutbox({ event, attempts: 0 });
    const publish = jest
      .fn<
        ReturnType<EventPublisher['publish']>,
        Parameters<EventPublisher['publish']>
      >()
      .mockRejectedValueOnce(new Error('RabbitMQ unavailable'))
      .mockResolvedValueOnce(undefined);
    const logger = { error: jest.fn() };
    const relay = new OutboxRelay(
      store,
      { publish },
      new CorrelationContext(),
      logger,
      { baseBackoffMs: 1 },
    );

    await expect(relay.publishPending('catalog')).resolves.toBe(0);
    expect(store.published).toBe(false);
    expect(store.attempts).toBe(1);

    await expect(relay.publishPending('catalog')).resolves.toBe(1);
    expect(store.published).toBe(true);
    expect(publish).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});
