import type { DomainEvent } from '../../../shared/events/domain-event';
import type {
  PriceChangedPayload,
  ProductEventPayload,
} from '../../../shared/events/contracts';
import type { Product } from '../domain/product';

export type EventIdentity = Readonly<{
  createId: () => string;
  correlationId: string;
  occurredAt: string;
}>;

export function toProductEventPayload(
  product: Product,
  categoryPath: readonly string[],
): ProductEventPayload {
  const s = product.snapshot;
  return {
    productId: s.id,
    version: s.version,
    sku: s.sku,
    slug: s.slug,
    name: s.name,
    description: s.description,
    kind: s.kind,
    status: s.status,
    categoryId: s.categoryId,
    categoryPath: [...categoryPath],
    brand: s.brand?.value ?? null,
    variants: s.variants.map((variant) => ({
      variantId: variant.id,
      sku: variant.sku,
      color: variant.color?.value ?? null,
      size: variant.size?.value ?? null,
      listPrice: variant.listPrice,
      currency: variant.currency,
    })),
    components: s.components.map((component) => ({ ...component })),
    updatedAt: s.updatedAt,
  };
}

export function productEvent(
  eventType: 'ProductCreated' | 'ProductUpdated',
  product: Product,
  categoryPath: readonly string[],
  identity: EventIdentity,
): DomainEvent<'ProductCreated' | 'ProductUpdated', ProductEventPayload> {
  return {
    eventId: identity.createId(),
    occurredAt: identity.occurredAt,
    correlationId: identity.correlationId,
    version: 1,
    eventType,
    payload: toProductEventPayload(product, categoryPath),
  };
}

export function priceChangedEvent(
  payload: PriceChangedPayload,
  identity: EventIdentity,
): DomainEvent<'PriceChanged', PriceChangedPayload> {
  return {
    eventId: identity.createId(),
    occurredAt: identity.occurredAt,
    correlationId: identity.correlationId,
    version: 1,
    eventType: 'PriceChanged',
    payload,
  };
}
