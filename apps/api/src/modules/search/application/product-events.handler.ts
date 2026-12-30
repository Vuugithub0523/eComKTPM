import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';
import type { ProductEventPayload } from '../../../shared/events/contracts';
import type { SearchRepository } from './search.repository';
import type { SearchCache } from './search-cache';

export class ProductEventsHandler {
  constructor(
    private readonly repository: SearchRepository,
    private readonly cache: SearchCache,
  ) {}

  handle(event: DomainEvent, transaction: Knex.Transaction): Promise<void> {
    if (
      event.eventType !== 'ProductCreated' &&
      event.eventType !== 'ProductUpdated'
    )
      return Promise.resolve();
    return this.repository
      .apply(event.payload as ProductEventPayload, transaction)
      .then(async () => {
        try {
          await this.cache.invalidate();
        } catch {
          /* Short cache TTL bounds stale results if Redis is unavailable. */
        }
      });
  }
}
