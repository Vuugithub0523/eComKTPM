import { PaymentAggregate } from './payment.aggregate';
import { InvalidRefundError } from './payment.errors';

const createPayment = (): PaymentAggregate =>
  PaymentAggregate.create({
    id: 'payment-1',
    orderId: 'order-1',
    userId: 'user-1',
    method: 'VNPAY',
    amount: 125_000,
    currency: 'VND',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  });

describe('PaymentAggregate', () => {
  it('accepts only the first successful transition', () => {
    const payment = createPayment();
    expect(payment.markSucceeded('gateway-1')).toBe(true);
    expect(payment.markSucceeded('gateway-1')).toBe(false);
    expect(payment.snapshot.status).toBe('SUCCEEDED');
  });

  it('does not transition twice when a failed callback is repeated', () => {
    const payment = createPayment();
    expect(payment.markFailed('DECLINED')).toBe(true);
    expect(payment.markFailed('DECLINED')).toBe(false);
    expect(payment.snapshot.failureCode).toBe('DECLINED');
  });

  it('supports partial then full refund and prevents over-refund', () => {
    const payment = createPayment();
    payment.markSucceeded('gateway-1');
    payment.refund(25_000);
    expect(payment.snapshot.status).toBe('PARTIALLY_REFUNDED');
    expect(() => payment.refund(100_001)).toThrow(InvalidRefundError);
    payment.refund(100_000);
    expect(payment.snapshot.status).toBe('REFUNDED');
  });

  it('rejects a refund before successful capture', () => {
    expect(() => createPayment().refund(100)).toThrow(InvalidRefundError);
  });
});
