import type {
  PaymentRequest,
  PaymentResult,
  PaymentStrategy,
} from '../ports/payment-strategy';
import type { GatewayFactory } from '../ports/gateway';

// Strategy: mock MoMo keeps the optional gateway replaceable without checkout changes.
export class MockMomoStrategy implements PaymentStrategy {
  readonly method = 'MOMO' as const;
  private readonly processor;

  constructor(factory?: GatewayFactory) {
    this.processor = factory?.createProcessor();
  }

  async initiate(request: PaymentRequest): Promise<PaymentResult> {
    if (!this.processor)
      return {
        status: 'PENDING',
        redirectUrl: `http://localhost:3001/mock-momo/${request.paymentId}`,
      };
    return this.processor.createPayment(request);
  }
}
