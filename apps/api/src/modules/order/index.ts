// Public API for Order: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type OrderPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type {
  OrderCancelled,
  OrderConfirmed,
  OrderCreated,
  OrderDelivered,
  OrderShipped,
} from '../../shared/events/contracts';
