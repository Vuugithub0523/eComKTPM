import { StartPaymentHandler } from './start-payment.handler';
import { CodStrategy } from '../strategies/cod.strategy';
import { PaymentStrategyFactory } from '../strategies/payment-strategy.factory';
import { PaymentAggregate } from '../../domain/payment.aggregate';

describe('StartPaymentHandler', () => {
  it('persists a payment intent and dispatches through the chosen Strategy', async () => {
    const saved: PaymentAggregate[] = [];
    const strategy = new CodStrategy();
    const handler = new StartPaymentHandler(
      new PaymentStrategyFactory([strategy]),
      {
        save: async (payment) => {
          saved.push(payment);
        },
        findByIdForUpdate: async () => undefined,
        findByOrderId: async () => undefined,
        saveRefund: async () => undefined,
      },
      { execute: async (work) => work({} as never) },
      { append: async () => undefined },
      () => 'payment-1',
    );
    await expect(
      handler.execute({
        orderId: 'order-1',
        userId: 'user-1',
        method: 'COD',
        amount: 10_000,
        currency: 'VND',
        correlationId: 'trace-1',
      }),
    ).resolves.toMatchObject({ paymentId: 'payment-1', status: 'PENDING' });
    expect(saved).toHaveLength(1);
    expect(saved[0]?.snapshot).toMatchObject({
      orderId: 'order-1',
      userId: 'user-1',
      method: 'COD',
      amount: 10_000,
    });
  });
});
