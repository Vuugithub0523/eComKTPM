import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { VnpayIpnController } from './vnpay-ipn.controller';

describe('VnpayIpnController sandbox endpoint', () => {
  it('creates a VNPay sandbox payment and returns its redirect URL', async () => {
    const execute = jest.fn().mockResolvedValue({
      paymentId: 'payment-1',
      redirectUrl: 'https://sandbox.test/pay',
    });
    const controller = new VnpayIpnController(
      { execute: jest.fn() } as never,
      true,
      { execute } as never,
      true,
      { parseIpn: jest.fn() } as never,
    );
    await expect(
      controller.startSandboxPayment(
        { orderId: 'order-1', userId: 'user-1', amount: 150_000 },
        'trace-1',
      ),
    ).resolves.toMatchObject({ redirectUrl: 'https://sandbox.test/pay' });
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 'order-1',
        userId: 'user-1',
        method: 'VNPAY',
        amount: 150_000,
        currency: 'VND',
        correlationId: 'trace-1',
      }),
    );
  });

  it('requires sandbox credentials and never makes the test route available in production by default', async () => {
    const controller = new VnpayIpnController(
      { execute: jest.fn() } as never,
      false,
      { execute: jest.fn() } as never,
      false,
      { parseIpn: jest.fn() } as never,
    );
    await expect(
      controller.startSandboxPayment({
        orderId: 'order-1',
        userId: 'user-1',
        amount: 10_000,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.receive({}, 'trace-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
