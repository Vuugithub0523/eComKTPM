import type { Knex } from 'knex';
import type { DomainEvent } from '../../events/domain-event';
import type { ModuleSchema } from '../../migrations/module-schemas';

export class OutboxWriter {
  async append(
    transaction: Knex.Transaction,
    schema: ModuleSchema,
    event: DomainEvent,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('outbox')
      .insert({
        event_id: event.eventId,
        event_type: event.eventType,
        occurred_at: event.occurredAt,
        correlation_id: event.correlationId,
        version: event.version,
        payload: JSON.stringify(event.payload),
      });
  }
}
