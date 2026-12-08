import type { Knex } from 'knex';
import type { IdentityUnitOfWork } from '../application/ports/identity-unit-of-work';

export class KnexIdentityUnitOfWork implements IdentityUnitOfWork<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  execute<T>(work: (transaction: Knex.Transaction) => Promise<T>): Promise<T> {
    return this.knex.transaction(work);
  }
}
