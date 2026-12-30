import type { DomainEvent } from './domain-event';

/**
 * Catalog product events (owner: Catalog / C). Payload schema v1.
 * `version` is the product aggregate version; consumers must ignore events
 * whose version is lower than the one they already applied.
 */
export type ProductEventVariant = Readonly<{
  variantId: string;
  sku: string;
  color: string | null;
  size: string | null;
  listPrice: number;
  currency: string;
}>;

export type ProductEventPayload = Readonly<{
  productId: string;
  version: number;
  sku: string;
  slug: string;
  name: string;
  description: string;
  kind: 'SIMPLE' | 'BUNDLE';
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  categoryId: string;
  categoryPath: readonly string[];
  brand: string | null;
  variants: readonly ProductEventVariant[];
  components: readonly { variantId: string; quantity: number }[];
  updatedAt: string;
}>;

export type PriceChangedPayload = Readonly<{
  productId: string;
  variantId: string;
  version: number;
  oldPrice: number;
  newPrice: number;
  currency: string;
}>;

export type UserRegisteredPayload = Readonly<{
  userId: string;
  email: string;
  initialTier: 3;
}>;

export type MemberTierChangedPayload = Readonly<{
  userId: string;
  oldTier: 0 | 1 | 2 | 3;
  newTier: 0 | 1 | 2 | 3;
  cumulativeSpend: number;
}>;

export type UserRegistered = DomainEvent<
  'UserRegistered',
  UserRegisteredPayload
>;
export type ProductCreated = DomainEvent<'ProductCreated', ProductEventPayload>;
export type ProductUpdated = DomainEvent<'ProductUpdated', ProductEventPayload>;
export type PriceChanged = DomainEvent<'PriceChanged', PriceChangedPayload>;
export type OrderCreated = DomainEvent<'OrderCreated'>;
export type PaymentSucceeded = DomainEvent<'PaymentSucceeded'>;
export type PaymentFailed = DomainEvent<'PaymentFailed'>;
export type OrderConfirmed = DomainEvent<'OrderConfirmed'>;
export type OrderCancelled = DomainEvent<'OrderCancelled'>;
export type ShipmentCreated = DomainEvent<'ShipmentCreated'>;
export type OrderShipped = DomainEvent<'OrderShipped'>;
export type OrderDelivered = DomainEvent<'OrderDelivered'>;
export type PaymentRefunded = DomainEvent<'PaymentRefunded'>;
export type MemberTierChanged = DomainEvent<
  'MemberTierChanged',
  MemberTierChangedPayload
>;
