import { createHmac } from 'node:crypto';
import { ProcessVnpayIpnHandler } from './process-vnpay-ipn.handler';
import { PaymentAggregate } from '../../domain/payment.aggregate';
import {
  VnpayAdapter,
  VnpaySignatureVerifier,
} from '../../infrastructure/gateways/vnpay.adapter';

describe('ProcessVnpayIpnHandler', () => {
  const secret = 'test-secret';
  const adapter = new VnpayAdapter(new VnpaySignatureVerifier(secret), {
    tmnCode: 'TESTCODE',
    payUrl: 'https://sandbox.test/pay',
    returnUrl: 'https://merchant.test/return',
    ipAddress: '127.0.0.1',
    secret,
  });

  const callback = (): Record<string, string> => {
    const fields = {
      vnp_TxnRef: 'payment-1',
      vnp_TransactionNo: 'gateway-1',
      vnp_Amount: '12500000',
      vnp_CurrCode: 'VND',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_PayDate: '20261201070000',
    };
    const data = Object.keys(fields)
      .sort()
      .map(
        (key) =>
          `${key}=${encodeURIComponent(fields[key as keyof typeof fields])}`,
      )
      .join('&');
    return {
      ...fields,
      vnp_SecureHash: createHmac('sha512', secret).update(data).digest('hex'),
    };
  };

  it('writes the state transition and event once for repeated IPNs', async () => {
    let payment = PaymentAggregate.create({
      id: 'payment-1',
      orderId: 'order-1',
      userId: 'user-1',
      method: 'VNPAY',
      amount: 125_000,
      currency: 'VND',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const events: unknown[] = [];
    let saves = 0;
    const handler = new ProcessVnpayIpnHandler(
      adapter,
      {
        save: async (next) => {
          payment = next;
          saves += 1;
        },
        findByIdForUpdate: async () => payment,
        findByOrderId: async () => undefined,
        saveRefund: async () => undefined,
      },
      { execute: async (work) => work({} as never) },
      {
        append: async (event) => {
          events.push(event);
        },
      },
      () => 'event-1',
      () => new Date('2026-12-01T01:00:00.000Z'),
    );

    await expect(handler.execute(callback(), 'trace-1')).resolves.toEqual({
      RspCode: '00',
      Message: 'Confirm Success',
    });
    await expect(handler.execute(callback(), 'trace-1')).resolves.toEqual({
      RspCode: '00',
      Message: 'Confirm Success',
    });
    expect(payment.snapshot.status).toBe('SUCCEEDED');
    expect(saves).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: 'PaymentSucceeded',
      correlationId: 'trace-1',
      payload: {
        orderId: 'order-1',
        userId: 'user-1',
        paymentId: 'payment-1',
        amount: 125_000,
      },
    });
  });

  it('rejects a tampered callback without persisting state or events', async () => {
    const payment = PaymentAggregate.create({
      id: 'payment-1',
      orderId: 'order-1',
      userId: 'user-1',
      method: 'VNPAY',
      amount: 125_000,
      currency: 'VND',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const save = jest.fn();
    const append = jest.fn();
    const handler = new ProcessVnpayIpnHandler(
      adapter,
      {
        save,
        findByIdForUpdate: async () => payment,
        findByOrderId: async () => undefined,
        saveRefund: async () => undefined,
      },
      { execute: async (work) => work({} as never) },
      { append },
    );
    const tampered = { ...callback(), vnp_Amount: '500' };
    await expect(handler.execute(tampered, 'trace-1')).resolves.toEqual({
      RspCode: '97',
      Message: 'Invalid signature or callback data',
    });
    expect(save).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
  });
});
