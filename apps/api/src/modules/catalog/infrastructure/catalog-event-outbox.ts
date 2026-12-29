import type { Knex } from 'knex';
import { OutboxWriter } from '../../../shared/messaging/outbox/outbox-writer';
import type { CatalogEventOutbox } from '../application/catalog.ports';

export class KnexCatalogEventOutbox implements CatalogEventOutbox<Knex.Transaction> {
  constructor(private readonly writer = new OutboxWriter()) {}

  append(
    event: Parameters<OutboxWriter['append']>[2],
    transaction: Knex.Transaction,
  ): Promise<void> {
    return this.writer.append(transaction, 'catalog', event);
  }
}
