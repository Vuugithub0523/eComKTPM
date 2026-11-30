import type { Knex } from 'knex';
import type { DomainEvent } from '../../events/domain-event';
import type { ModuleSchema } from '../../migrations/module-schemas';
import type { OutboxRecord, OutboxStore } from './outbox.types';

type OutboxRow = {
  event_id: string;
  event_type: string;
  occurred_at: Date | string;
  correlation_id: string;
  version: number;
  payload: Readonly<Record<string, unknown>>;
  attempts: number;
};

export class KnexOutboxStore implements OutboxStore {
  constructor(private readonly knex: Knex) {}

  async claimBatch(
    schema: ModuleSchema,
    batchSize: number,
    leaseDurationMs: number,
  ): Promise<OutboxRecord[]> {
    return this.knex.transaction(async (transaction) => {
      const rows = await transaction
        .withSchema(schema)
        .table<OutboxRow>('outbox')
        .select(
          'event_id',
          'event_type',
          'occurred_at',
          'correlation_id',
          'version',
          'payload',
          'attempts',
        )
        .whereNull('published_at')
        .andWhere('available_at', '<=', transaction.fn.now())
        .andWhere((query) => {
          query
            .whereNull('locked_until')
            .orWhere('locked_until', '<', transaction.fn.now());
        })
        .orderBy('occurred_at')
        .limit(batchSize)
        .forUpdate()
        .skipLocked();

      if (rows.length === 0) {
        return [];
      }

      await transaction
        .withSchema(schema)
        .table('outbox')
        .whereIn(
          'event_id',
          rows.map((row) => row.event_id),
        )
        .update({
          locked_until: transaction.raw(
            "NOW() + (? * INTERVAL '1 millisecond')",
            [leaseDurationMs],
          ),
        });

      return rows.map((row) => ({
        attempts: row.attempts,
        event: {
          eventId: row.event_id,
          eventType: row.event_type,
          occurredAt:
            row.occurred_at instanceof Date
              ? row.occurred_at.toISOString()
              : new Date(row.occurred_at).toISOString(),
          correlationId: row.correlation_id,
          version: row.version,
          payload: row.payload,
        } satisfies DomainEvent,
      }));
    });
  }

  async markPublished(schema: ModuleSchema, eventId: string): Promise<void> {
    await this.knex
      .withSchema(schema)
      .table('outbox')
      .where({ event_id: eventId })
      .update({
        published_at: this.knex.fn.now(),
        locked_until: null,
        last_error: null,
      });
  }

  async scheduleRetry(
    schema: ModuleSchema,
    eventId: string,
    attempts: number,
    availableAt: Date,
    error: string,
  ): Promise<void> {
    await this.knex
      .withSchema(schema)
      .table('outbox')
      .where({ event_id: eventId })
      .update({
        attempts,
        available_at: availableAt,
        locked_until: null,
        last_error: error.slice(0, 2000),
      });
  }
}
