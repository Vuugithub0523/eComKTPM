import type {
  GatewayFactory,
  PaymentProcessor,
  RefundProcessor,
  SignatureVerifier,
} from '../../application/ports/gateway';
import { VnpayAdapter, VnpaySignatureVerifier } from './vnpay.adapter';

// Abstract Factory: all gateway capabilities share one credential set and adapter.
export class VnpayFactory implements GatewayFactory {
  private readonly adapter: VnpayAdapter;
  private readonly verifier: VnpaySignatureVerifier;

  constructor(config: ConstructorParameters<typeof VnpayAdapter>[1]) {
    this.verifier = new VnpaySignatureVerifier(config.secret);
    this.adapter = new VnpayAdapter(this.verifier, config);
  }

  createProcessor(): PaymentProcessor {
    return this.adapter;
  }
  createRefundProcessor(): RefundProcessor {
    return this.adapter;
  }
  createSignatureVerifier(): SignatureVerifier {
    return this.verifier;
  }
}
