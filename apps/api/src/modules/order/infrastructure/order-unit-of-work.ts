import type { Knex } from 'knex';
import type { OrderUnitOfWork } from '../application/ports/order-unit-of-work';

export class KnexOrderUnitOfWork implements OrderUnitOfWork<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  execute<T>(work: (transaction: Knex.Transaction) => Promise<T>): Promise<T> {
    return this.knex.transaction(work);
  }
}
