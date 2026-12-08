import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Post,
  Query,
  ServiceUnavailableException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ProcessVnpayIpnHandler } from '../application/commands/process-vnpay-ipn.handler';
import { StartPaymentHandler } from '../application/commands/start-payment.handler';
import { VnpayAdapter } from '../infrastructure/gateways/vnpay.adapter';
import {
  PAYMENT_SANDBOX_TESTING_ENABLED,
  PAYMENT_START_HANDLER,
  VNPAY_ADAPTER,
  VNPAY_CONFIGURED,
  VNPAY_IPN_HANDLER,
} from '../payment.tokens';

@Controller('payments/vnpay')
export class VnpayIpnController {
  constructor(
    @Inject(VNPAY_IPN_HANDLER)
    private readonly handler: ProcessVnpayIpnHandler<unknown>,
    @Inject(VNPAY_CONFIGURED) private readonly configured: boolean,
    @Inject(PAYMENT_START_HANDLER)
    private readonly startPayment: StartPaymentHandler<unknown>,
    @Inject(PAYMENT_SANDBOX_TESTING_ENABLED)
    private readonly sandboxTestingEnabled: boolean,
    @Inject(VNPAY_ADAPTER) private readonly adapter: VnpayAdapter,
  ) {}

  @Post('sandbox')
  async startSandboxPayment(
    @Body()
    body: Readonly<{
      orderId?: string;
      userId?: string;
      amount?: number;
      currency?: string;
      returnUrl?: string;
    }>,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    if (!this.sandboxTestingEnabled) throw new NotFoundException();
    if (!this.configured)
      throw new ServiceUnavailableException(
        'Set VNPAY_TMN_CODE and VNPAY_HASH_SECRET to use VNPay Sandbox',
      );
    if (
      !body.orderId ||
      !body.userId ||
      !Number.isFinite(body.amount) ||
      (body.amount ?? 0) <= 0
    ) {
      throw new BadRequestException(
        'orderId, userId, and a positive amount are required for sandbox testing',
      );
    }
    return this.startPayment.execute({
      orderId: body.orderId,
      userId: body.userId,
      method: 'VNPAY',
      amount: body.amount!,
      currency: body.currency ?? 'VND',
      ...(body.returnUrl ? { returnUrl: body.returnUrl } : {}),
      correlationId: correlationId ?? randomUUID(),
    });
  }

  @Get('ipn')
  async receive(
    @Query() query: Record<string, string | string[]>,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    if (!this.configured)
      throw new ServiceUnavailableException('VNPay sandbox is not configured');
    const parameters = Object.fromEntries(
      Object.entries(query).map(([key, value]) => [
        key,
        Array.isArray(value) ? (value[0] ?? '') : value,
      ]),
    );
    return this.handler.execute(parameters, correlationId ?? randomUUID());
  }

  @Get('return')
  receiveBrowserReturn(@Query() query: Record<string, string | string[]>) {
    if (!this.configured)
      throw new ServiceUnavailableException('VNPay sandbox is not configured');
    const parameters = Object.fromEntries(
      Object.entries(query).map(([key, value]) => [
        key,
        Array.isArray(value) ? (value[0] ?? '') : value,
      ]),
    );
    try {
      const result = this.adapter.parseIpn(parameters);
      return {
        paymentId: result.orderReference,
        result: result.succeeded ? 'SUCCEEDED' : 'FAILED',
        message:
          'Payment status is confirmed asynchronously through VNPay IPN.',
      };
    } catch {
      throw new BadRequestException(
        'VNPay return signature or data is invalid',
      );
    }
  }
}
