import type { Knex } from 'knex';
import type { PricingUnitOfWork } from '../application/pricing.repository';

export class KnexPricingUnitOfWork implements PricingUnitOfWork<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  execute<T>(work: (transaction: Knex.Transaction) => Promise<T>): Promise<T> {
    return this.knex.transaction(work);
  }
}
