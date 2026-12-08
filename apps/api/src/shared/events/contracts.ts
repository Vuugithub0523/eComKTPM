import type { DomainEvent } from './domain-event';

export type UserRegistered = DomainEvent<'UserRegistered'>;
export type ProductCreated = DomainEvent<'ProductCreated'>;
export type ProductUpdated = DomainEvent<'ProductUpdated'>;
export type PriceChanged = DomainEvent<'PriceChanged'>;
export type OrderCreated = DomainEvent<'OrderCreated'>;
export type PaymentSucceeded = DomainEvent<'PaymentSucceeded'>;
export type PaymentFailed = DomainEvent<'PaymentFailed'>;
export type OrderConfirmed = DomainEvent<'OrderConfirmed'>;
export type OrderCancelled = DomainEvent<'OrderCancelled'>;
export type ShipmentCreated = DomainEvent<'ShipmentCreated'>;
export type OrderShipped = DomainEvent<'OrderShipped'>;
export type OrderDelivered = DomainEvent<'OrderDelivered'>;
export type PaymentRefunded = DomainEvent<'PaymentRefunded'>;
export type MemberTierChanged = DomainEvent<'MemberTierChanged'>;
