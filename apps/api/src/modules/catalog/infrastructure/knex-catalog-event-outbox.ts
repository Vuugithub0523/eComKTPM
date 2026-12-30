import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';
import { OutboxWriter } from '../../../shared/messaging/outbox/outbox-writer';
import type { CatalogEventOutbox } from '../application/ports/catalog-ports';

export class KnexCatalogEventOutbox implements CatalogEventOutbox<Knex.Transaction> {
  constructor(private readonly writer = new OutboxWriter()) {}

  append(event: DomainEvent, transaction: Knex.Transaction): Promise<void> {
    return this.writer.append(transaction, 'catalog', event);
  }
}
