# Catalog bounded context

## Responsibility and boundaries

Catalog owns product descriptions, category hierarchy, variants, SKU uniqueness,
and current catalog prices. Product and Category data live in the `catalog`
PostgreSQL schema. Other modules use the exported `CatalogPort` contract rather
than importing Catalog internals.

Products are the aggregate root for variants. Product writes validate variant
SKU uniqueness within the request, non-negative prices, and variant ownership.
Every product update increments `version`. Product deletion is soft deletion
through `deleted_at`; public reads and `CatalogPort.getVariants` omit deleted
products.

## API and CQRS

- Public reads: `GET /catalog/categories`, `GET /catalog/products`, and
  `GET /catalog/products/:id`; bundle details use
  `GET /catalog/products/:id/bundle`.
- Catalog writes: `POST`, `PATCH`, and `DELETE` under `/catalog/admin/*`,
  protected by authentication and `catalog:write`. Product cloning is
  `POST /catalog/admin/products/:id/clone`; bundle creation is
  `POST /catalog/admin/bundles`.
- Commands use a transaction-backed repository and append domain events to
  `catalog.outbox` in that same transaction. Queries read through the
  Catalog repository.
- Category API responses are composed into a tree from flat persisted rows.
- `CachingCatalogProxy` caches each returned variant at
  `catalog:variant:{variantId}` in Redis for 60 seconds. Update and soft-delete
  commands invalidate affected variant keys after commit; a Redis failure is
  logged and reads fall back to the repository.

## Events

Catalog currently emits `ProductCreated`, `ProductUpdated`, and
`PriceChanged`. Soft deletion increments the product version and records
`deleted_at`, but does not publish a deletion event until the proposed
`ProductDeleted` contract is approved; see
[`ADR-0006-product-deleted-event.md`](../adr/ADR-0006-product-deleted-event.md).

## Cart Redis key proposal

- Authenticated user: `cart:{userId}`
- Guest session: `cart:guest:{guestId}`

The guest identifier should be a random opaque identifier, not personal data.
Define guest-to-user cart merge behavior and TTL as a separate Cart decision
before enabling the guest cart in production.

## Bounded Context Canvas

- **Domain:** product catalog, category hierarchy, sellable variants, and
  product bundles.
- **Core concepts:** `Product`, `Variant`, `CategoryNode`, `CatalogBundle`.
- **Commands:** create/update/delete product and category, clone product, and
  create bundle.
- **Queries:** category tree, product list/detail, and bundle detail.
- **Upstream:** administrators supply product/category changes; Inventory
  supplies stock events under its approved contract.
- **Downstream:** Cart and Pricing use `CatalogPort`; Search consumes versioned
  product and price events.
- **Consistency:** writes and outbox records are atomic; Search is an
  eventually consistent projection. Catalog remains authoritative for prices.
- **Policies:** module-owned `catalog` schema, no cross-schema foreign keys,
  soft delete until `ProductDeleted` is approved.

## Catalog demo data proposal

Create about 2,000 products using an explicitly invoked deterministic data
generator, with fixed category/brand/variant pools and stable IDs/SKUs. Do not
seed on application startup. The generator should be idempotent and should run
only against a designated local/demo database.
