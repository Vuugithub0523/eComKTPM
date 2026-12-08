import type { GatewayFactory } from '../ports/gateway';
import type {
  PaymentRequest,
  PaymentResult,
  PaymentStrategy,
} from '../ports/payment-strategy';

// Strategy: VNPay initiation delegates to its matching abstract gateway family.
export class VnpayStrategy implements PaymentStrategy {
  readonly method = 'VNPAY' as const;
  private readonly processor;

  constructor(factory: GatewayFactory) {
    this.processor = factory.createProcessor();
  }

  initiate(request: PaymentRequest): Promise<PaymentResult> {
    return this.processor.createPayment(request);
  }
}
