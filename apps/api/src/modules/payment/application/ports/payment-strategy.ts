import type { PaymentMethod } from '../../index';

export type PaymentRequest = Readonly<{
  paymentId: string;
  orderId: string;
  amount: number;
  currency: string;
  returnUrl?: string;
}>;

export type PaymentResult = Readonly<{
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  redirectUrl?: string;
  gatewayTransactionId?: string;
  failureCode?: string;
}>;

export interface PaymentStrategy {
  readonly method: PaymentMethod;
  initiate(request: PaymentRequest): Promise<PaymentResult>;
}
