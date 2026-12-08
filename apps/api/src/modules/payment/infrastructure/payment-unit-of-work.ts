import type { Knex } from 'knex';
import type { PaymentUnitOfWork } from '../application/ports/payment-unit-of-work';

export class KnexPaymentUnitOfWork implements PaymentUnitOfWork<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  execute<T>(work: (transaction: Knex.Transaction) => Promise<T>): Promise<T> {
    return this.knex.transaction(work);
  }
}
