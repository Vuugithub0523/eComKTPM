import type { LoggerService } from '@nestjs/common';
import { CorrelationContext } from '../../logger/correlation-context';
import type { ModuleSchema } from '../../migrations/module-schemas';
import type { EventPublisher, OutboxStore } from './outbox.types';

export type OutboxRelayOptions = Readonly<{
  batchSize?: number;
  leaseDurationMs?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
}>;

export class OutboxRelay {
  private readonly batchSize: number;
  private readonly leaseDurationMs: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;

  constructor(
    private readonly store: OutboxStore,
    private readonly publisher: EventPublisher,
    private readonly correlation: CorrelationContext,
    private readonly logger: Pick<LoggerService, 'error'>,
    options: OutboxRelayOptions = {},
  ) {
    this.batchSize = options.batchSize ?? 100;
    this.leaseDurationMs = options.leaseDurationMs ?? 30_000;
    this.baseBackoffMs = options.baseBackoffMs ?? 1_000;
    this.maxBackoffMs = options.maxBackoffMs ?? 60_000;
  }

  async publishPending(schema: ModuleSchema): Promise<number> {
    const records = await this.store.claimBatch(
      schema,
      this.batchSize,
      this.leaseDurationMs,
    );
    let publishedCount = 0;

    for (const record of records) {
      await this.correlation.run(record.event.correlationId, async () => {
        try {
          await this.publisher.publish(record.event);
          await this.store.markPublished(schema, record.event.eventId);
          publishedCount += 1;
        } catch (error) {
          const attempts = record.attempts + 1;
          const backoffMs = Math.min(
            this.baseBackoffMs * 2 ** (attempts - 1),
            this.maxBackoffMs,
          );
          const message =
            error instanceof Error ? error.message : String(error);
          await this.store.scheduleRetry(
            schema,
            record.event.eventId,
            attempts,
            new Date(Date.now() + backoffMs),
            message,
          );
          this.logger.error(
            `Outbox publish failed for ${record.event.eventId}; retry scheduled`,
            error,
          );
        }
      });
    }

    return publishedCount;
  }
}
