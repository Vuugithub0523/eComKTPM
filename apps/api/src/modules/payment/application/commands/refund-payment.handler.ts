import { randomUUID } from 'node:crypto';
import type { DomainEvent } from '../../../../shared/events/domain-event';
import type { PaymentEventOutbox } from '../ports/payment-event-outbox';
import type { PaymentRepository } from '../ports/payment.repository';
import type { PaymentUnitOfWork } from '../ports/payment-unit-of-work';
import type { RefundProcessor } from '../ports/gateway';
import { InvalidRefundError } from '../../domain/payment.errors';

export class RefundPaymentHandler<TTransaction> {
  constructor(
    private readonly processor: RefundProcessor,
    private readonly payments: PaymentRepository<TTransaction>,
    private readonly unitOfWork: PaymentUnitOfWork<TTransaction>,
    private readonly outbox: PaymentEventOutbox<TTransaction>,
    private readonly createId: () => string = randomUUID,
  ) {}

  async execute(
    command: Readonly<{
      paymentId: string;
      amount: number;
      reason: string;
      correlationId: string;
    }>,
  ): Promise<void> {
    await this.unitOfWork.execute(async (transaction) => {
      const payment = await this.payments.findByIdForUpdate(
        command.paymentId,
        transaction,
      );
      if (!payment) throw new InvalidRefundError('Payment was not found');
      const snapshot = payment.snapshot;
      if (
        snapshot.method !== 'VNPAY' ||
        !snapshot.gatewayTransactionId ||
        !snapshot.gatewayTransactionDate
      ) {
        throw new InvalidRefundError(
          'Only captured VNPay payments can be refunded automatically',
        );
      }
      await this.processor.refund({
        gatewayTransactionId: snapshot.gatewayTransactionId,
        paymentReference: snapshot.id,
        transactionDate: snapshot.gatewayTransactionDate,
        amount: command.amount,
        currency: snapshot.currency,
        capturedAmount: snapshot.amount,
        reason: command.reason,
      });
      payment.refund(command.amount);
      const refundId = this.createId();
      await this.payments.save(payment, transaction);
      await this.payments.saveRefund(
        {
          id: refundId,
          paymentId: snapshot.id,
          amount: command.amount,
          reason: command.reason,
        },
        transaction,
      );
      const event: DomainEvent<'PaymentRefunded'> = {
        eventId: this.createId(),
        occurredAt: new Date().toISOString(),
        correlationId: command.correlationId,
        version: 1,
        eventType: 'PaymentRefunded',
        payload: {
          orderId: snapshot.orderId,
          userId: snapshot.userId,
          paymentId: snapshot.id,
          amount: command.amount,
        },
      };
      await this.outbox.append(event, transaction);
    });
  }
}
