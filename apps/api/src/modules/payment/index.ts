// Public API for Payment: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type PaymentPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type {
  PaymentFailed,
  PaymentRefunded,
  PaymentSucceeded,
} from '../../shared/events/contracts';
