import type { IdentityUnitOfWork } from '../application/ports/identity-unit-of-work';

export class InMemoryIdentityUnitOfWork implements IdentityUnitOfWork<unknown> {
  async execute<T>(work: (transaction: unknown) => Promise<T>): Promise<T> {
    return work(undefined);
  }
}
