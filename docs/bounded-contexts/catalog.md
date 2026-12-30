# Catalog bounded context

## Purpose and ownership

Catalog is the write source for products, variants, categories, and bundles. Its PostgreSQL data is owned by schema `catalog`; only Catalog repositories query it. Public HTTP reads expose active products and the category tree. Admin mutations require `catalog:write`. Product DELETE is a version-checked soft archive that emits ProductUpdated; records are not physically removed.

## Aggregate and invariants

- `Product` is the aggregate root; `Variant` belongs to it. Product and variant SKUs are unique, variants share a currency, and mutations use the aggregate version for optimistic concurrency.
- `BUNDLE` products compose external variant IDs and positive quantities. Those references are IDs, not cross-schema foreign keys.
- `CategoryNode` is a Composite tree. A category must have an existing parent, and category deletion is rejected while products or child categories depend on it.
- `AttributePool` interns brand/color/size values within the Catalog process. It does not own persistence or share objects across modules.

## Public contract and events

`CatalogPort` is exported from `modules/catalog/index.ts`: `getVariants()` supplies trusted list prices to Pricing, `listSearchableProducts()` pages active products for consumer queries, and `listProductsForReindex()` pages every product state so Search can reconcile archived documents after recovery. ProductCreated/ProductUpdated and PriceChanged are written to Catalog's outbox in the same transaction as the aggregate. The product event payload is schema version 1 and carries an aggregate version; Search ignores older aggregate versions.

Search consumes event payloads and builds its own read model. It never imports a Catalog repository or queries schema `catalog`.

## Decisions and limits

The seed contains 2,000 clearly marked DRAFT demo products across 4 root groups and 22 listed child categories. The brief's “14 subcategories” conflicts with the detailed list; the detailed list is preserved. Demo items have stable IDs/SKUs, zero prices, and no invented brand or images; they are not sellable until completed by an administrator.

The bundle component model and clone command are implemented. Shared attribute values use the Flyweight pool in the domain/application path; no cache is placed in CatalogPort price reads, so Pricing sees the latest committed list price.
