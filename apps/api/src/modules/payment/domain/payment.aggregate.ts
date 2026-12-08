import {
  InvalidPaymentTransitionError,
  InvalidRefundError,
} from './payment.errors';

export type PaymentStatus =
  'PENDING' | 'SUCCEEDED' | 'FAILED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

export type PaymentSnapshot = Readonly<{
  id: string;
  orderId: string;
  userId: string;
  method: 'COD' | 'VNPAY' | 'MOMO';
  amount: number;
  currency: string;
  status: PaymentStatus;
  gatewayTransactionId?: string;
  gatewayTransactionDate?: string;
  failureCode?: string;
  refundedAmount: number;
  createdAt: string;
  updatedAt: string;
}>;

export class PaymentAggregate {
  private constructor(private state: PaymentSnapshot) {}

  static create(
    input: Omit<PaymentSnapshot, 'status' | 'refundedAmount'>,
  ): PaymentAggregate {
    if (!input.id || !input.orderId || !input.userId) {
      throw new InvalidPaymentTransitionError(
        'Payment, order, and user IDs are required',
      );
    }
    if (
      !Number.isFinite(input.amount) ||
      input.amount < 0 ||
      !/^[A-Z]{3}$/.test(input.currency)
    ) {
      throw new InvalidPaymentTransitionError(
        'Payment amount or currency is invalid',
      );
    }
    return new PaymentAggregate({
      ...input,
      status: 'PENDING',
      refundedAmount: 0,
    });
  }

  static rehydrate(snapshot: PaymentSnapshot): PaymentAggregate {
    return new PaymentAggregate(snapshot);
  }

  get snapshot(): PaymentSnapshot {
    return { ...this.state };
  }

  markSucceeded(
    gatewayTransactionId?: string,
    gatewayTransactionDate?: string,
  ): boolean {
    if (this.state.status !== 'PENDING') return false;
    this.state = {
      ...this.state,
      status: 'SUCCEEDED',
      ...(gatewayTransactionId ? { gatewayTransactionId } : {}),
      ...(gatewayTransactionDate ? { gatewayTransactionDate } : {}),
      updatedAt: new Date().toISOString(),
    };
    return true;
  }

  markFailed(failureCode: string): boolean {
    if (this.state.status !== 'PENDING') return false;
    if (!failureCode)
      throw new InvalidPaymentTransitionError('Failure code is required');
    this.state = {
      ...this.state,
      status: 'FAILED',
      failureCode,
      updatedAt: new Date().toISOString(),
    };
    return true;
  }

  refund(amount: number): void {
    if (
      this.state.status !== 'SUCCEEDED' &&
      this.state.status !== 'PARTIALLY_REFUNDED'
    ) {
      throw new InvalidRefundError('Only a successful payment can be refunded');
    }
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      this.state.refundedAmount + amount > this.state.amount
    ) {
      throw new InvalidRefundError(
        'Refund amount must be positive and cannot exceed the captured amount',
      );
    }
    const refundedAmount = this.state.refundedAmount + amount;
    this.state = {
      ...this.state,
      refundedAmount,
      status:
        refundedAmount === this.state.amount
          ? 'REFUNDED'
          : 'PARTIALLY_REFUNDED',
      updatedAt: new Date().toISOString(),
    };
  }
}
