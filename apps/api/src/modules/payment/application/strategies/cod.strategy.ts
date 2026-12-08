import type {
  PaymentRequest,
  PaymentResult,
  PaymentStrategy,
} from '../ports/payment-strategy';

// Strategy: COD follows the same initiation port without an external gateway.
export class CodStrategy implements PaymentStrategy {
  readonly method = 'COD' as const;

  async initiate(_request: PaymentRequest): Promise<PaymentResult> {
    return { status: 'PENDING' };
  }
}
