export interface PaymentUnitOfWork<TTransaction> {
  execute<T>(work: (transaction: TTransaction) => Promise<T>): Promise<T>;
}
