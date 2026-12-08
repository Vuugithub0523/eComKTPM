import type { PaymentAggregate } from '../../domain/payment.aggregate';

export interface PaymentRepository<TTransaction> {
  save(payment: PaymentAggregate, transaction: TTransaction): Promise<void>;
  findByIdForUpdate(
    id: string,
    transaction: TTransaction,
  ): Promise<PaymentAggregate | undefined>;
  findByOrderId(
    orderId: string,
    transaction?: TTransaction,
  ): Promise<PaymentAggregate | undefined>;
  saveRefund(
    refund: Readonly<{
      id: string;
      paymentId: string;
      amount: number;
      reason: string;
    }>,
    transaction: TTransaction,
  ): Promise<void>;
}
