# ADR-0007: Search fallback uses a Search-owned PostgreSQL projection

- Status: Accepted
- Date: 2026-12-08

## Context

Elasticsearch failure must not make Search unavailable, while module rules forbid Search from reading Catalog's schema or repository internals.

## Decision

Search consumes Catalog's versioned outbox events into `search.product_documents` and uses that projection for PostgreSQL fallback. Full reindex reads only the public `CatalogPort`. Redis caches query pages for three seconds with a generation key advanced on product events. Elasticsearch is the primary search engine and uses external aggregate versions; a circuit breaker and bounded requests select the fallback path.

## Consequences

- PostgreSQL fallback remains inside schema `search`; no cross-schema query or foreign key is introduced.
- Event delivery can lag, so both the projection and Elasticsearch are eventually consistent with Catalog. Checkout continues to use Pricing/Catalog rather than a Search result.
- Timeouts are configured to fit within the five-second fallback objective, but runtime measurement is still required before claiming it is achieved.
- The 300 ms p95 / 500 RPS target remains unverified until a documented load test is run.
