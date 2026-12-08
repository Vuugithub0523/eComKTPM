import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  PaymentRequest,
  PaymentResult,
} from '../../application/ports/payment-strategy';
import type {
  PaymentProcessor,
  RefundProcessor,
  SignatureVerifier,
} from '../../application/ports/gateway';
import { CircuitBreaker } from '../../application/circuit-breaker';
import { Retrier } from '../../application/retry';

class TransientVnpayError extends Error {}

export type VnpayIpnResult = Readonly<{
  gatewayTransactionId: string;
  orderReference: string;
  amount: number;
  currency: 'VND';
  transactionDate: string;
  succeeded: boolean;
  failureCode?: string;
}>;

export class VnpaySignatureVerifier implements SignatureVerifier {
  constructor(private readonly hashSecret: string) {
    if (!hashSecret) throw new Error('VNPAY_HASH_SECRET is required');
  }

  verify(parameters: Readonly<Record<string, string>>): boolean {
    const supplied = parameters.vnp_SecureHash;
    if (!supplied) return false;
    const hashData = Object.keys(parameters)
      .filter(
        (key) =>
          key.startsWith('vnp_') &&
          key !== 'vnp_SecureHash' &&
          key !== 'vnp_SecureHashType',
      )
      .sort()
      .map((key) => `${key}=${encodeURIComponent(parameters[key] ?? '')}`)
      .join('&');
    const expected = createHmac('sha512', this.hashSecret)
      .update(hashData, 'utf8')
      .digest();
    let actual: Buffer;
    try {
      actual = Buffer.from(supplied, 'hex');
    } catch {
      return false;
    }
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }
}

// Adapter / ACL: VNPay wire fields are validated and translated before reaching Payment.
export class VnpayAdapter implements PaymentProcessor, RefundProcessor {
  private readonly breaker = new CircuitBreaker(3, 10_000);
  private readonly retrier = new Retrier({
    attempts: 3,
    baseDelayMs: 100,
    maxDelayMs: 1_000,
  });

  constructor(
    private readonly verifier: VnpaySignatureVerifier,
    private readonly config: Readonly<{
      tmnCode: string;
      payUrl: string;
      returnUrl: string;
      ipAddress: string;
      secret: string;
      refundUrl?: string;
      refundActor?: string;
    }>,
  ) {}

  async createPayment(request: PaymentRequest): Promise<PaymentResult> {
    const now = new Date();
    const params: Record<string, string> = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: this.config.tmnCode,
      vnp_Amount: String(Math.round(request.amount * 100)),
      vnp_CurrCode: request.currency,
      vnp_TxnRef: request.paymentId,
      vnp_OrderInfo: `Thanh toan don hang ${request.orderId}`,
      vnp_OrderType: 'other',
      vnp_Locale: 'vn',
      vnp_ReturnUrl: request.returnUrl ?? this.config.returnUrl,
      vnp_IpAddr: this.config.ipAddress,
      vnp_CreateDate: this.formatDate(now),
      vnp_ExpireDate: this.formatDate(new Date(now.getTime() + 15 * 60_000)),
    };
    const hashData = Object.keys(params)
      .sort()
      .map((key) => `${key}=${encodeURIComponent(params[key]!)}`)
      .join('&');
    params.vnp_SecureHash = createHmac('sha512', this.config.secret)
      .update(hashData, 'utf8')
      .digest('hex');
    const query = Object.entries(params)
      .map(
        ([key, value]) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
      )
      .join('&');
    return { status: 'PENDING', redirectUrl: `${this.config.payUrl}?${query}` };
  }

  parseIpn(parameters: Readonly<Record<string, string>>): VnpayIpnResult {
    if (!this.verifier.verify(parameters))
      throw new Error('Invalid VNPay signature');
    const required = [
      'vnp_TxnRef',
      'vnp_TransactionNo',
      'vnp_Amount',
      'vnp_CurrCode',
      'vnp_ResponseCode',
      'vnp_TransactionStatus',
      'vnp_PayDate',
    ];
    if (required.some((field) => !parameters[field]))
      throw new Error('VNPay IPN is missing required fields');
    const minorAmount = Number(parameters.vnp_Amount);
    if (
      !Number.isSafeInteger(minorAmount) ||
      minorAmount < 0 ||
      parameters.vnp_CurrCode !== 'VND'
    ) {
      throw new Error('VNPay IPN amount or currency is invalid');
    }
    const succeeded =
      parameters.vnp_ResponseCode === '00' &&
      parameters.vnp_TransactionStatus === '00';
    return {
      gatewayTransactionId: parameters.vnp_TransactionNo!,
      orderReference: parameters.vnp_TxnRef!,
      amount: minorAmount / 100,
      currency: 'VND',
      transactionDate: parameters.vnp_PayDate ?? '',
      succeeded,
      ...(succeeded ? {} : { failureCode: parameters.vnp_ResponseCode! }),
    };
  }

  async refund(
    request: Parameters<RefundProcessor['refund']>[0],
  ): Promise<void> {
    if (
      request.currency !== 'VND' ||
      !request.transactionDate ||
      !request.gatewayTransactionId
    ) {
      throw new Error('VNPay refund requires a valid VND capture reference');
    }
    const created = new Date();
    const fields: Record<string, string> = {
      vnp_RequestId: randomUUID().replaceAll('-', '').slice(0, 32),
      vnp_Version: '2.1.0',
      vnp_Command: 'refund',
      vnp_TmnCode: this.config.tmnCode,
      vnp_TransactionType:
        request.amount === request.capturedAmount ? '02' : '03',
      vnp_TxnRef: request.paymentReference,
      vnp_Amount: String(Math.round(request.amount * 100)),
      vnp_TransactionNo: request.gatewayTransactionId,
      vnp_TransactionDate: request.transactionDate,
      vnp_CreateBy: this.config.refundActor ?? 'ecom-system',
      vnp_CreateDate: this.formatDate(created),
      vnp_IpAddr: this.config.ipAddress,
      vnp_OrderInfo: request.reason.slice(0, 255),
    };
    const checksum = [
      fields.vnp_RequestId,
      fields.vnp_Version,
      fields.vnp_Command,
      fields.vnp_TmnCode,
      fields.vnp_TransactionType,
      fields.vnp_TxnRef,
      fields.vnp_Amount,
      fields.vnp_TransactionNo,
      fields.vnp_TransactionDate,
      fields.vnp_CreateBy,
      fields.vnp_CreateDate,
      fields.vnp_IpAddr,
      fields.vnp_OrderInfo,
    ].join('|');
    fields.vnp_SecureHash = createHmac('sha512', this.config.secret)
      .update(checksum, 'utf8')
      .digest('hex');
    await this.breaker.execute(() =>
      this.retrier.execute(
        async () => {
          let response: Response;
          try {
            response = await fetch(
              this.config.refundUrl ??
                'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(fields),
                signal: AbortSignal.timeout(10_000),
              },
            );
          } catch (error) {
            throw new TransientVnpayError(
              error instanceof Error ? error.message : 'VNPay network failure',
            );
          }
          if (response.status >= 500)
            throw new TransientVnpayError(
              `VNPay refund returned HTTP ${response.status}`,
            );
          if (!response.ok)
            throw new Error(`VNPay refund returned HTTP ${response.status}`);
          const result: unknown = await response.json();
          if (
            typeof result !== 'object' ||
            result === null ||
            !('vnp_ResponseCode' in result) ||
            result.vnp_ResponseCode !== '00'
          ) {
            throw new Error('VNPay rejected the refund request');
          }
        },
        (error) => error instanceof TransientVnpayError,
      ),
    );
  }

  private formatDate(value: Date): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(value)
      .reduce<Record<string, string>>((result, part) => {
        result[part.type] = part.value;
        return result;
      }, {});
    return `${parts.year}${parts.month}${parts.day}${parts.hour}${parts.minute}${parts.second}`;
  }
}
