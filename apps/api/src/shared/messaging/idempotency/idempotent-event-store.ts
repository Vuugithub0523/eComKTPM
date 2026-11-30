import type { Knex } from 'knex';
import type { DomainEvent } from '../../events/domain-event';
import type { ModuleSchema } from '../../migrations/module-schemas';

export interface IdempotentEventStore {
  processOnce(
    schema: ModuleSchema,
    event: DomainEvent,
    process: (transaction: Knex.Transaction) => Promise<void>,
  ): Promise<boolean>;
}
