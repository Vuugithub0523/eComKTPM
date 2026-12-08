import type { PaymentRequest, PaymentResult } from './payment-strategy';

export interface PaymentProcessor {
  createPayment(request: PaymentRequest): Promise<PaymentResult>;
}

export interface RefundProcessor {
  refund(
    request: Readonly<{
      gatewayTransactionId: string;
      paymentReference: string;
      transactionDate: string;
      amount: number;
      currency: string;
      capturedAmount: number;
      reason: string;
    }>,
  ): Promise<void>;
}

export interface SignatureVerifier {
  verify(parameters: Readonly<Record<string, string>>): boolean;
}

export interface GatewayFactory {
  createProcessor(): PaymentProcessor;
  createRefundProcessor(): RefundProcessor;
  createSignatureVerifier(): SignatureVerifier;
}
