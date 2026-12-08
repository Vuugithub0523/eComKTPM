import type { DomainEvent } from '../../../../shared/events/domain-event';
import type { StartPaymentHandler } from '../commands/start-payment.handler';
import type { RefundPaymentHandler } from '../commands/refund-payment.handler';
import type { PaymentRepository } from '../ports/payment.repository';

type OrderCreatedPayload = Readonly<{
  orderId: string;
  customerId: string;
  paymentMethod: 'COD' | 'VNPAY' | 'MOMO';
  total: number;
  currency: string;
}>;

type OrderCancelledPayload = Readonly<{
  orderId: string;
  reason?: string;
}>;

/**
 * Payment side of the order/payment choreography:
 * - OrderCreated starts a payment intent (COD never calls a gateway).
 * - OrderCancelled refunds captured VNPay payments that were not refunded yet.
 */
export class PaymentOrderEventsHandler<TTransaction> {
  constructor(
    private readonly payments: PaymentRepository<TTransaction>,
    private readonly startPayment: StartPaymentHandler<TTransaction>,
    private readonly refundPayment: RefundPaymentHandler<TTransaction>,
  ) {}

  async handle(event: DomainEvent): Promise<void> {
    if (event.eventType === 'OrderCreated') {
      await this.onOrderCreated(event as DomainEvent<'OrderCreated'>);
      return;
    }
    if (event.eventType === 'OrderCancelled') {
      await this.onOrderCancelled(event as DomainEvent<'OrderCancelled'>);
    }
  }

  private async onOrderCreated(
    event: DomainEvent<'OrderCreated'>,
  ): Promise<void> {
    const payload = event.payload as Partial<OrderCreatedPayload>;
    if (!this.isOrderCreatedPayload(payload)) {
      return;
    }
    const existing = await this.payments.findByOrderId(payload.orderId);
    if (existing) {
      return;
    }
    await this.startPayment.execute({
      orderId: payload.orderId,
      userId: payload.customerId,
      method: payload.paymentMethod,
      amount: payload.total,
      currency: payload.currency,
      correlationId: event.correlationId,
    });
  }

  private async onOrderCancelled(
    event: DomainEvent<'OrderCancelled'>,
  ): Promise<void> {
    const payload = event.payload as Partial<OrderCancelledPayload>;
    if (typeof payload.orderId !== 'string' || !payload.orderId) {
      return;
    }
    const payment = await this.payments.findByOrderId(payload.orderId);
    if (!payment) {
      return;
    }
    const snapshot = payment.snapshot;
    const remaining = snapshot.amount - snapshot.refundedAmount;
    if (
      snapshot.method !== 'VNPAY' ||
      snapshot.status !== 'SUCCEEDED' ||
      remaining <= 0
    ) {
      return;
    }
    await this.refundPayment.execute({
      paymentId: snapshot.id,
      amount: remaining,
      reason: payload.reason ?? 'ORDER_CANCELLED',
      correlationId: event.correlationId,
    });
  }

  private isOrderCreatedPayload(
    payload: Partial<OrderCreatedPayload>,
  ): payload is OrderCreatedPayload {
    return (
      typeof payload.orderId === 'string' &&
      payload.orderId.length > 0 &&
      typeof payload.customerId === 'string' &&
      payload.customerId.length > 0 &&
      (payload.paymentMethod === 'COD' ||
        payload.paymentMethod === 'VNPAY' ||
        payload.paymentMethod === 'MOMO') &&
      typeof payload.total === 'number' &&
      Number.isFinite(payload.total) &&
      payload.total >= 0 &&
      typeof payload.currency === 'string' &&
      payload.currency.length === 3
    );
  }
}
