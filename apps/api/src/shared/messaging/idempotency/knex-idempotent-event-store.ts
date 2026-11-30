import type { Knex } from 'knex';
import type { DomainEvent } from '../../events/domain-event';
import type { ModuleSchema } from '../../migrations/module-schemas';
import type { IdempotentEventStore } from './idempotent-event-store';

export class KnexIdempotentEventStore implements IdempotentEventStore {
  constructor(private readonly knex: Knex) {}

  async processOnce(
    schema: ModuleSchema,
    event: DomainEvent,
    process: (transaction: Knex.Transaction) => Promise<void>,
  ): Promise<boolean> {
    return this.knex.transaction(async (transaction) => {
      const inserted = await transaction
        .withSchema(schema)
        .table('processed_events')
        .insert({
          event_id: event.eventId,
          event_type: event.eventType,
        })
        .onConflict('event_id')
        .ignore()
        .returning('event_id');

      if (inserted.length === 0) {
        return false;
      }

      await process(transaction);
      return true;
    });
  }
}
