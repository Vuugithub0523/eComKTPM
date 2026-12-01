export interface OrderUnitOfWork<TTransaction> {
  execute<T>(work: (transaction: TTransaction) => Promise<T>): Promise<T>;
}
