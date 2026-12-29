# ADR-0011: Eventual consistency between Catalog and Search

- Status: Accepted
- Date: 2026-12-30

## Context

Search is updated through events and an index worker, so synchronously updating
Elasticsearch in a Catalog transaction would couple availability and latency
of two different read/write models.

## Decision

Accept eventual consistency from Catalog through the Search PostgreSQL
projection to Elasticsearch. Catalog writes and outbox events remain atomic;
Search consumers are idempotent and version-aware. PostgreSQL Search remains
available as the fallback when Elasticsearch is unavailable. Product detail
and checkout prices are always read from Catalog/Pricing, not Search.

## Consequences

Catalog changes may not appear in Search immediately. The project will report
observed propagation delay and load-test results only when measured against a
running stack; no latency or throughput threshold is claimed by this ADR.
