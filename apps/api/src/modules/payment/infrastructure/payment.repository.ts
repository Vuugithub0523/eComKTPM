import type { Knex } from 'knex';
import type { PaymentRepository } from '../application/ports/payment.repository';
import {
  PaymentAggregate,
  type PaymentSnapshot,
  type PaymentStatus,
} from '../domain/payment.aggregate';

type PaymentRow = {
  id: string;
  order_id: string;
  user_id: string;
  method: PaymentSnapshot['method'];
  amount: string | number;
  currency: string;
  status: PaymentStatus;
  gateway_transaction_id: string | null;
  gateway_transaction_date: string | null;
  failure_code: string | null;
  refunded_amount: string | number;
  created_at: Date | string;
  updated_at: Date | string;
};

export class KnexPaymentRepository implements PaymentRepository<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  async save(
    payment: PaymentAggregate,
    transaction: Knex.Transaction,
  ): Promise<void> {
    const snapshot = payment.snapshot;
    await transaction
      .withSchema('payment')
      .table('payments')
      .insert({
        id: snapshot.id,
        order_id: snapshot.orderId,
        user_id: snapshot.userId,
        method: snapshot.method,
        amount: snapshot.amount,
        currency: snapshot.currency,
        status: snapshot.status,
        gateway_transaction_id: snapshot.gatewayTransactionId ?? null,
        gateway_transaction_date: snapshot.gatewayTransactionDate ?? null,
        failure_code: snapshot.failureCode ?? null,
        refunded_amount: snapshot.refundedAmount,
        created_at: snapshot.createdAt,
        updated_at: snapshot.updatedAt,
      })
      .onConflict('id')
      .merge({
        status: snapshot.status,
        gateway_transaction_id: snapshot.gatewayTransactionId ?? null,
        gateway_transaction_date: snapshot.gatewayTransactionDate ?? null,
        failure_code: snapshot.failureCode ?? null,
        refunded_amount: snapshot.refundedAmount,
        updated_at: snapshot.updatedAt,
      });
  }

  async findByIdForUpdate(
    id: string,
    transaction: Knex.Transaction,
  ): Promise<PaymentAggregate | undefined> {
    const row = await transaction
      .withSchema('payment')
      .table<PaymentRow>('payments')
      .where('id', id)
      .forUpdate()
      .first();
    return row ? PaymentAggregate.rehydrate(this.toSnapshot(row)) : undefined;
  }

  async findByOrderId(
    orderId: string,
    transaction?: Knex.Transaction,
  ): Promise<PaymentAggregate | undefined> {
    const query = transaction ?? this.knex;
    const row = await query
      .withSchema('payment')
      .table<PaymentRow>('payments')
      .where('order_id', orderId)
      .orderBy('created_at', 'desc')
      .first();
    return row ? PaymentAggregate.rehydrate(this.toSnapshot(row)) : undefined;
  }

  async saveRefund(
    refund: Readonly<{
      id: string;
      paymentId: string;
      amount: number;
      reason: string;
    }>,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction.withSchema('payment').table('refunds').insert({
      id: refund.id,
      payment_id: refund.paymentId,
      amount: refund.amount,
      reason: refund.reason,
      status: 'SUCCEEDED',
    });
  }

  private toSnapshot(row: PaymentRow): PaymentSnapshot {
    return {
      id: row.id,
      orderId: row.order_id,
      userId: row.user_id,
      method: row.method,
      amount: Number(row.amount),
      currency: row.currency,
      status: row.status,
      ...(row.gateway_transaction_id
        ? { gatewayTransactionId: row.gateway_transaction_id }
        : {}),
      ...(row.gateway_transaction_date
        ? { gatewayTransactionDate: row.gateway_transaction_date }
        : {}),
      ...(row.failure_code ? { failureCode: row.failure_code } : {}),
      refundedAmount: Number(row.refunded_amount),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }
}
