import type {
  GatewayFactory,
  PaymentProcessor,
  RefundProcessor,
  SignatureVerifier,
} from '../../application/ports/gateway';
import type { PaymentRequest } from '../../application/ports/payment-strategy';

class MockMomoProcessor implements PaymentProcessor {
  async createPayment(request: PaymentRequest) {
    return {
      status: 'PENDING' as const,
      redirectUrl: `http://localhost:3001/mock-momo/${request.paymentId}`,
    };
  }
}

class MockMomoRefundProcessor implements RefundProcessor {
  async refund(): Promise<void> {
    // Mock gateway accepts refunds; production code must use a provider-specific adapter.
  }
}

class MockMomoSignatureVerifier implements SignatureVerifier {
  verify(): boolean {
    return true;
  }
}

// Abstract Factory: mock MoMo capabilities are provided as a consistent family.
export class MockMomoFactory implements GatewayFactory {
  createProcessor(): PaymentProcessor {
    return new MockMomoProcessor();
  }
  createRefundProcessor(): RefundProcessor {
    return new MockMomoRefundProcessor();
  }
  createSignatureVerifier(): SignatureVerifier {
    return new MockMomoSignatureVerifier();
  }
}
