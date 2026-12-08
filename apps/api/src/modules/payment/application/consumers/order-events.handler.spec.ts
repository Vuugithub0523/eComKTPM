import type { DomainEvent } from '../../../../shared/events/domain-event';
import { PaymentAggregate } from '../../domain/payment.aggregate';
import type { RefundPaymentHandler } from '../commands/refund-payment.handler';
import type { StartPaymentHandler } from '../commands/start-payment.handler';
import { PaymentOrderEventsHandler } from './order-events.handler';

const orderCreated = (
  overrides: Partial<{
    orderId: string;
    customerId: string;
    paymentMethod: 'COD' | 'VNPAY' | 'MOMO';
    total: number;
    currency: string;
  }> = {},
): DomainEvent<'OrderCreated'> => ({
  eventId: 'event-order-created',
  occurredAt: '2026-12-01T00:00:00.000Z',
  correlationId: 'trace-order',
  version: 1,
  eventType: 'OrderCreated',
  payload: {
    orderId: 'order-1',
    customerId: 'user-1',
    status: 'PENDING',
    paymentMethod: 'VNPAY',
    total: 250_000,
    currency: 'VND',
    items: [],
    ...overrides,
  },
});

const orderCancelled = (
  orderId = 'order-1',
): DomainEvent<'OrderCancelled'> => ({
  eventId: 'event-order-cancelled',
  occurredAt: '2026-12-01T00:10:00.000Z',
  correlationId: 'trace-cancel',
  version: 1,
  eventType: 'OrderCancelled',
  payload: { orderId, reason: 'CUSTOMER_REQUEST' },
});

describe('PaymentOrderEventsHandler', () => {
  const startExecute = jest.fn();
  const refundExecute = jest.fn();
  let payments: Map<string, PaymentAggregate>;
  let handler: PaymentOrderEventsHandler<unknown>;

  beforeEach(() => {
    startExecute.mockReset();
    refundExecute.mockReset();
    payments = new Map();
    handler = new PaymentOrderEventsHandler(
      {
        save: async (payment) => {
          payments.set(payment.snapshot.id, payment);
        },
        findByIdForUpdate: async (id) => payments.get(id),
        findByOrderId: async (orderId) =>
          [...payments.values()].find(
            (payment) => payment.snapshot.orderId === orderId,
          ),
        saveRefund: async () => undefined,
      },
      { execute: startExecute } as unknown as StartPaymentHandler<unknown>,
      { execute: refundExecute } as unknown as RefundPaymentHandler<unknown>,
    );
  });

  it('starts a payment when OrderCreated is first received', async () => {
    await handler.handle(orderCreated());

    expect(startExecute).toHaveBeenCalledWith({
      orderId: 'order-1',
      userId: 'user-1',
      method: 'VNPAY',
      amount: 250_000,
      currency: 'VND',
      correlationId: 'trace-order',
    });
  });

  it('does not create a second payment for the same order', async () => {
    const existing = PaymentAggregate.create({
      id: 'payment-1',
      orderId: 'order-1',
      userId: 'user-1',
      method: 'VNPAY',
      amount: 250_000,
      currency: 'VND',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    payments.set(existing.snapshot.id, existing);

    await handler.handle(orderCreated());

    expect(startExecute).not.toHaveBeenCalled();
  });

  it('refunds the remaining amount of a captured VNPay payment on cancellation', async () => {
    const payment = PaymentAggregate.create({
      id: 'payment-1',
      orderId: 'order-1',
      userId: 'user-1',
      method: 'VNPAY',
      amount: 250_000,
      currency: 'VND',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    payment.markSucceeded('gateway-1', '20261201070000');
    payments.set(payment.snapshot.id, payment);

    await handler.handle(orderCancelled());

    expect(refundExecute).toHaveBeenCalledWith({
      paymentId: 'payment-1',
      amount: 250_000,
      reason: 'CUSTOMER_REQUEST',
      correlationId: 'trace-cancel',
    });
  });

  it('does not refund a payment that has not been captured', async () => {
    const payment = PaymentAggregate.create({
      id: 'payment-1',
      orderId: 'order-1',
      userId: 'user-1',
      method: 'VNPAY',
      amount: 250_000,
      currency: 'VND',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    payments.set(payment.snapshot.id, payment);

    await handler.handle(orderCancelled());

    expect(refundExecute).not.toHaveBeenCalled();
  });
});
