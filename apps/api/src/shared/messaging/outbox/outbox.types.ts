import type { DomainEvent } from '../../events/domain-event';
import type { ModuleSchema } from '../../migrations/module-schemas';

export type OutboxRecord = Readonly<{
  event: DomainEvent;
  attempts: number;
}>;

export interface OutboxStore {
  claimBatch(
    schema: ModuleSchema,
    batchSize: number,
    leaseDurationMs: number,
  ): Promise<OutboxRecord[]>;
  markPublished(schema: ModuleSchema, eventId: string): Promise<void>;
  scheduleRetry(
    schema: ModuleSchema,
    eventId: string,
    attempts: number,
    availableAt: Date,
    error: string,
  ): Promise<void>;
}

export interface EventPublisher {
  publish(event: DomainEvent): Promise<void>;
}
