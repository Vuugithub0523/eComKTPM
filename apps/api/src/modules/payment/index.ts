export type PaymentMethod = 'COD' | 'VNPAY' | 'MOMO';
import type { ModulePort } from '../../shared/modules/module-port';

export type PaymentPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type {
  PaymentResult,
  PaymentRequest,
  PaymentStrategy,
} from './application/ports/payment-strategy';
export type {
  GatewayFactory,
  PaymentProcessor,
  RefundProcessor,
  SignatureVerifier,
} from './application/ports/gateway';
export { PaymentAggregate } from './domain/payment.aggregate';
export type {
  PaymentSnapshot,
  PaymentStatus,
} from './domain/payment.aggregate';
export { PaymentStrategyFactory } from './application/strategies/payment-strategy.factory';
export { CodStrategy } from './application/strategies/cod.strategy';
export { VnpayStrategy } from './application/strategies/vnpay.strategy';
export { MockMomoStrategy } from './application/strategies/mock-momo.strategy';
export {
  CircuitBreaker,
  CircuitOpenError,
} from './application/circuit-breaker';
export { VnpayFactory } from './infrastructure/gateways/vnpay.factory';
export { MockMomoFactory } from './infrastructure/gateways/mock-momo.factory';
export { StartPaymentHandler } from './application/commands/start-payment.handler';
export type { StartPaymentCommand } from './application/commands/start-payment.handler';
export { RefundPaymentHandler } from './application/commands/refund-payment.handler';
export { PaymentOrderEventsHandler } from './application/consumers/order-events.handler';
export {
  VnpayAdapter,
  VnpaySignatureVerifier,
} from './infrastructure/gateways/vnpay.adapter';

export type {
  PaymentFailed,
  PaymentRefunded,
  PaymentSucceeded,
} from '../../shared/events/contracts';
