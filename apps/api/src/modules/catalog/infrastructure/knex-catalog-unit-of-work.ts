import type { Knex } from 'knex';
import type { CatalogUnitOfWork } from '../application/ports/catalog-ports';

export class KnexCatalogUnitOfWork implements CatalogUnitOfWork<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  execute<T>(work: (transaction: Knex.Transaction) => Promise<T>): Promise<T> {
    return this.knex.transaction(work);
  }
}
