# ADR-0010: CQRS for authoritative writes and Search read models

- Status: Accepted
- Date: 2026-12-30

## Context

Catalog and Pricing need authoritative, transactional writes while Search
needs filters, facets, and cursor reads without querying other module schemas.

## Decision

Keep module writes behind commands and module-owned repositories. Build Search
PostgreSQL projections from versioned events and synchronize Elasticsearch
asynchronously. Search reads use Elasticsearch when available and fall back
to the Search-owned PostgreSQL projection. Catalog remains the source for
product detail and checkout price.

## Consequences

Writes and read models can be optimized independently and module boundaries
remain explicit. Search results can lag Catalog updates; projection replay and
idempotent consumers are required for recovery.
