# ADR-0008: Catalog product event payload v1

- Status: Proposed for Catalog/Search/Inventory/Pricing consumer review
- Date: 2026-12-08

## Context

The initial repository exposed ProductCreated, ProductUpdated, and PriceChanged as generic event types without typed payloads. Search needs a self-contained product document to update its own projection without reading Catalog internals. Inventory and other consumers may also subscribe to these event names.

## Proposed decision

Catalog's ProductCreated and ProductUpdated payload v1 includes product identity, aggregate version, category path, state, variants, list prices, currency, and bundle component IDs. PriceChanged v1 includes product/variant IDs, aggregate version, old/new price, and currency. `DomainEvent.version` identifies the event payload schema version; `payload.version` is the Catalog aggregate version used for stale-event suppression.

## Compatibility and review

This changes the compile-time public event contract and is a draft until all consumers are checked. Before merge, Catalog must confirm payload fields and schema version with Search, Inventory, Pricing, and the team. Add fields compatibly or publish a new event schema version; do not silently reinterpret an existing payload. No PR has been opened or merged by this work.
