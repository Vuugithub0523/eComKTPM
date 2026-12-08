// Public API for Order: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type OrderPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type {
  OrderAggregate,
  OrderLine,
  OrderSnapshot,
  ShippingAddress,
} from './domain/order.aggregate';
export type { OrderStatus } from './domain/order-state';
export { OrderPaymentEventsHandler } from './application/consumers/payment-events.handler';
export type {
  OrderCancelled,
  OrderConfirmed,
  OrderCreated,
  OrderDelivered,
  OrderShipped,
} from '../../shared/events/contracts';
