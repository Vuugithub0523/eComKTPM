import { randomUUID } from 'node:crypto';
import type { DomainEvent } from '../../../../shared/events/domain-event';
import type { PaymentEventOutbox } from '../ports/payment-event-outbox';
import type { PaymentRepository } from '../ports/payment.repository';
import type { PaymentUnitOfWork } from '../ports/payment-unit-of-work';
import type { VnpayAdapter } from '../../infrastructure/gateways/vnpay.adapter';
import type { PaymentSnapshot } from '../../domain/payment.aggregate';

export type VnpayIpnResponse = Readonly<{
  RspCode: '00' | '01' | '02' | '97' | '99';
  Message: string;
}>;

export class ProcessVnpayIpnHandler<TTransaction> {
  constructor(
    private readonly adapter: VnpayAdapter,
    private readonly payments: PaymentRepository<TTransaction>,
    private readonly unitOfWork: PaymentUnitOfWork<TTransaction>,
    private readonly outbox: PaymentEventOutbox<TTransaction>,
    private readonly createId: () => string = randomUUID,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(
    parameters: Readonly<Record<string, string>>,
    correlationId: string,
  ): Promise<VnpayIpnResponse> {
    let callback;
    try {
      callback = this.adapter.parseIpn(parameters);
    } catch {
      return { RspCode: '97', Message: 'Invalid signature or callback data' };
    }

    try {
      const known = await this.unitOfWork.execute(async (transaction) => {
        const payment = await this.payments.findByIdForUpdate(
          callback.orderReference,
          transaction,
        );
        if (!payment) return 'missing' as const;
        const snapshot = payment.snapshot;
        if (
          snapshot.method !== 'VNPAY' ||
          snapshot.amount !== callback.amount ||
          snapshot.currency !== callback.currency
        ) {
          return 'mismatch' as const;
        }
        if (snapshot.status !== 'PENDING') return 'duplicate' as const;

        const changed = callback.succeeded
          ? payment.markSucceeded(
              callback.gatewayTransactionId,
              callback.transactionDate,
            )
          : payment.markFailed(callback.failureCode ?? 'PAYMENT_FAILED');
        if (!changed) return 'duplicate' as const;

        await this.payments.save(payment, transaction);
        const event = this.paymentEvent(
          payment.snapshot,
          callback.succeeded,
          correlationId,
        );
        await this.outbox.append(event, transaction);
        return 'processed' as const;
      });

      if (known === 'missing')
        return { RspCode: '01', Message: 'Payment not found' };
      if (known === 'mismatch')
        return { RspCode: '02', Message: 'Payment data mismatch' };
      return { RspCode: '00', Message: 'Confirm Success' };
    } catch {
      return { RspCode: '99', Message: 'Payment processing failed' };
    }
  }

  private paymentEvent(
    payment: PaymentSnapshot,
    succeeded: boolean,
    correlationId: string,
  ): DomainEvent {
    const occurredAt = this.now().toISOString();
    return {
      eventId: this.createId(),
      occurredAt,
      correlationId,
      version: 1,
      eventType: succeeded ? 'PaymentSucceeded' : 'PaymentFailed',
      payload: succeeded
        ? {
            orderId: payment.orderId,
            userId: payment.userId,
            paymentId: payment.id,
            amount: payment.amount,
            paidAt: occurredAt,
          }
        : {
            orderId: payment.orderId,
            userId: payment.userId,
            reasonCode: payment.failureCode ?? 'PAYMENT_FAILED',
          },
    };
  }
}
