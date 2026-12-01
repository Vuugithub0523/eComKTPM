// Public API for Payment: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type PaymentMethod = 'COD' | 'VNPAY' | 'MOMO';

// Generic placeholder until the payment flow contract is agreed.
export type PaymentPort<TRequest, TResult> = ModulePort<TRequest, TResult>;

export type {
  PaymentFailed,
  PaymentRefunded,
  PaymentSucceeded,
} from '../../shared/events/contracts';
