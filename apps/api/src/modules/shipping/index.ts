// Public API for Shipping: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type ShippingPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type {
  OrderDelivered,
  OrderShipped,
  ShipmentCreated,
} from '../../shared/events/contracts';
