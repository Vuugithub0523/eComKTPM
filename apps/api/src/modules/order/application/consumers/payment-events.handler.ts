import { randomUUID } from 'node:crypto';
import type { DomainEvent } from '../../../../shared/events/domain-event';
import type { InventoryPort } from '../../../inventory';
import type { OrderEventOutbox } from '../ports/order-event-outbox';
import type { OrderRepository } from '../ports/order.repository';

type PaymentSucceededPayload = Readonly<{
  orderId: string;
  userId: string;
  paymentId: string;
  amount: number;
}>;

type PaymentFailedPayload = Readonly<{
  orderId: string;
  userId: string;
  reasonCode?: string;
}>;

/**
 * Order side of the order/payment choreography:
 * - PaymentSucceeded confirms a pending order.
 * - PaymentFailed cancels the order and releases its stock reservation.
 */
export class OrderPaymentEventsHandler<TTransaction = unknown> {
  constructor(
    private readonly inventory: InventoryPort<TTransaction>,
    private readonly orders: OrderRepository<TTransaction>,
    private readonly outbox: OrderEventOutbox<TTransaction>,
    private readonly createId: () => string = randomUUID,
  ) {}

  async handle(event: DomainEvent, transaction: TTransaction): Promise<void> {
    if (event.eventType === 'PaymentSucceeded') {
      await this.onSucceeded(
        event as DomainEvent<'PaymentSucceeded'>,
        transaction,
      );
      return;
    }
    if (event.eventType === 'PaymentFailed') {
      await this.onFailed(event as DomainEvent<'PaymentFailed'>, transaction);
    }
  }

  private async onSucceeded(
    event: DomainEvent<'PaymentSucceeded'>,
    transaction: TTransaction,
  ): Promise<void> {
    const payload = event.payload as Partial<PaymentSucceededPayload>;
    if (!payload.orderId || !payload.userId) {
      return;
    }
    const order = await this.orders.findById(payload.orderId, transaction);
    if (!order || order.snapshot.customerId !== payload.userId) {
      return;
    }
    if (order.status !== 'PENDING') {
      return;
    }

    const confirmed = order.transitionTo('CONFIRMED');
    await this.orders.save(confirmed, transaction);
    await this.outbox.append(
      {
        eventId: this.createId(),
        occurredAt: new Date().toISOString(),
        correlationId: event.correlationId,
        version: 1,
        eventType: 'OrderConfirmed',
        payload: {
          orderId: order.id,
          customerId: order.snapshot.customerId,
          paymentId: payload.paymentId,
        },
      },
      transaction,
    );
  }

  private async onFailed(
    event: DomainEvent<'PaymentFailed'>,
    transaction: TTransaction,
  ): Promise<void> {
    const payload = event.payload as Partial<PaymentFailedPayload>;
    if (!payload.orderId || !payload.userId) {
      return;
    }
    const order = await this.orders.findById(payload.orderId, transaction);
    if (!order || order.snapshot.customerId !== payload.userId) {
      return;
    }
    if (order.status !== 'PENDING') {
      return;
    }

    const cancelled = order.transitionTo('CANCELLED');
    await this.inventory.release(order.id, transaction);
    await this.orders.save(cancelled, transaction);
    await this.outbox.append(
      {
        eventId: this.createId(),
        occurredAt: new Date().toISOString(),
        correlationId: event.correlationId,
        version: 1,
        eventType: 'OrderCancelled',
        payload: {
          orderId: order.id,
          reason: 'PAYMENT_FAILED',
          reasonCode: payload.reasonCode ?? 'PAYMENT_FAILED',
        },
      },
      transaction,
    );
  }
}
