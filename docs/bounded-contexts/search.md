# Search bounded context

## Purpose and ownership

Search is a read model, not a product write aggregate. Schema `search` owns `product_documents`, including the last Catalog aggregate version and the last Elasticsearch-indexed version. Search queries never read schema `catalog`.

## Synchronization and query path

Search consumes versioned ProductCreated/ProductUpdated events through an idempotent RabbitMQ consumer, updates its PostgreSQL projection only when the incoming aggregate version is newer, then a worker indexes pending documents in Elasticsearch using external versions. Full reindex pages through the public `CatalogPort`, including archived products so a recovery can reconcile stale active documents.

Queries use Elasticsearch first. If it fails, Search queries only its own PostgreSQL projection, with matching keyword/variant filters, sorting, cursor paging, count, and facets. Each fallback SQL statement has a 1-second PostgreSQL statement timeout; Elasticsearch initialization/search calls have bounded HTTP timeouts. These bounds are an implementation target, not measured proof of the 5-second end-to-end requirement.

Redis caches result pages for 3 seconds. Cache keys include a generation and normalized request digest; product events increment the generation. Cache read/write failures do not fail search. This short TTL also bounds stale cache entries during Redis or event-processing failure.

## Invariants and public contract

- A lower aggregate version never overwrites a newer projection.
- Reindexing the same version resets `indexed_version` and queues the document again; it does not silently skip already-indexed products.
- Brand/color/size filters are case-insensitive in both Elasticsearch and the PostgreSQL fallback.
- Cursor state contains only sort value and product ID; clients cannot select SQL columns.
- `SearchPort` and `SEARCH_PORT` are exported by `index.ts`.

## Limits

The PDF target is p95 below 300 ms at 500 requests/second. No benchmark has been run in this workspace. Elasticsearch, PostgreSQL, and Redis runtime behavior still needs Docker-backed integration and load measurement.
