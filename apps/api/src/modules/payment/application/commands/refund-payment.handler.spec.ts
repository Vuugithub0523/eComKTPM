import { RefundPaymentHandler } from './refund-payment.handler';
import { PaymentAggregate } from '../../domain/payment.aggregate';

describe('RefundPaymentHandler', () => {
  it('calls the gateway, stores refund, and puts PaymentRefunded in the outbox atomically', async () => {
    const payment = PaymentAggregate.create({
      id: 'payment-1',
      orderId: 'order-1',
      userId: 'user-1',
      method: 'VNPAY',
      amount: 100_000,
      currency: 'VND',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    payment.markSucceeded('txn-1', '20261201070000');
    const calls: string[] = [];
    const handler = new RefundPaymentHandler(
      {
        refund: async (request) => {
          calls.push(`gateway:${request.amount}`);
        },
      },
      {
        save: async () => {
          calls.push('payment');
        },
        findByIdForUpdate: async () => payment,
        findByOrderId: async () => payment,
        saveRefund: async () => {
          calls.push('refund');
        },
      },
      { execute: async (work) => work({} as never) },
      {
        append: async (event) => {
          calls.push(`outbox:${event.eventType}`);
        },
      },
      () => 'refund-1',
    );
    await handler.execute({
      paymentId: 'payment-1',
      amount: 20_000,
      reason: 'Customer cancellation',
      correlationId: 'trace-1',
    });
    expect(payment.snapshot.status).toBe('PARTIALLY_REFUNDED');
    expect(calls).toEqual([
      'gateway:20000',
      'payment',
      'refund',
      'outbox:PaymentRefunded',
    ]);
  });
});
