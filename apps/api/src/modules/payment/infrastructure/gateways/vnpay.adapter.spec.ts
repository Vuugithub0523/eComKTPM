import { createHmac } from 'node:crypto';
import { VnpayAdapter, VnpaySignatureVerifier } from './vnpay.adapter';

const sign = (
  data: Record<string, string>,
  secret: string,
): Record<string, string> => {
  const hashData = Object.keys(data)
    .sort()
    .map((key) => `${key}=${encodeURIComponent(data[key]!)}`)
    .join('&');
  return {
    ...data,
    vnp_SecureHash: createHmac('sha512', secret).update(hashData).digest('hex'),
  };
};

describe('VnpayAdapter', () => {
  const secret = 'sandbox-secret';
  const adapter = new VnpayAdapter(new VnpaySignatureVerifier(secret), {
    tmnCode: 'TESTCODE',
    payUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    returnUrl: 'https://merchant.test/payment/return',
    ipAddress: '127.0.0.1',
    secret,
  });

  it('rejects a callback with an invalid signature', () => {
    const callback = sign(
      {
        vnp_TxnRef: 'payment-1',
        vnp_TransactionNo: 'tx-1',
        vnp_Amount: '12500000',
        vnp_CurrCode: 'VND',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_PayDate: '20261201070000',
      },
      secret,
    );
    expect(() =>
      adapter.parseIpn({ ...callback, vnp_Amount: '12500001' }),
    ).toThrow('Invalid VNPay signature');
  });

  it('maps a signed successful IPN into the normalized payment result', () => {
    const callback = sign(
      {
        vnp_TxnRef: 'payment-1',
        vnp_TransactionNo: 'tx-1',
        vnp_Amount: '12500000',
        vnp_CurrCode: 'VND',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_PayDate: '20261201070000',
      },
      secret,
    );
    expect(adapter.parseIpn(callback)).toMatchObject({
      orderReference: 'payment-1',
      gatewayTransactionId: 'tx-1',
      amount: 125_000,
      succeeded: true,
    });
  });

  it('builds a VNPay redirect URL with an HMAC signature', async () => {
    const result = await adapter.createPayment({
      paymentId: 'payment-1',
      orderId: 'order-1',
      amount: 125_000,
      currency: 'VND',
    });
    expect(result.status).toBe('PENDING');
    expect(result.redirectUrl).toContain('vnp_SecureHash=');
    expect(result.redirectUrl).toContain('vnp_Amount=12500000');
  });
});
