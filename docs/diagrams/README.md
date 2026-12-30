# C diagram checklist

The latest assignment table in the supplied PDF lists 14 C diagrams. It says AR-06 and SQ-11 moved to C; SQ-11's sequence crosses Shipping (B), Order (A), Loyalty (D), and Notification (B), so this file documents the boundary handoffs and does not claim those modules are implemented by C. UC-05 is split into the Search and Cart use cases, giving the 14 requested artifacts below.

| ID    | Artifact                              | File                                                                                        | Scope note                                                           |
| ----- | ------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| AR-03 | Catalog component                     | [AR-03-catalog.mmd](catalog/AR-03-catalog.mmd)                                              | Catalog layers and public ports                                      |
| AR-06 | Deployment                            | [AR-06-deployment.mmd](search/AR-06-deployment.mmd)                                         | Existing Compose services; module ports remain internal to API :3001 |
| UC-02 | Search, cart, checkout                | [UC-02-customer-search-cart-order.mmd](cart/UC-02-customer-search-cart-order.mmd)           | Checkout handoff to A                                                |
| UC-05 | Search use case                       | [UC-05-search-use-case.mmd](search/UC-05-search-use-case.mmd)                               | C portion of shared use-case specification                           |
| UC-05 | Cart use case                         | [UC-05-cart-use-case.mmd](cart/UC-05-cart-use-case.mmd)                                     | C portion of shared use-case specification                           |
| CL-06 | Pricing and Cart                      | [CL-06-pricing-cart.mmd](pricing/CL-06-pricing-cart.mmd)                                    | Pricing decorators and CartPort                                      |
| CL-07 | Catalog and Search                    | [CL-07-catalog-search.mmd](catalog/CL-07-catalog-search.mmd)                                | Composite, Prototype, Flyweight, Proxy, Iterator roles               |
| SQ-02 | Search fallback                       | [SQ-02-elasticsearch-fallback.mmd](search/SQ-02-elasticsearch-fallback.mmd)                 | Search-owned PostgreSQL fallback                                     |
| SQ-03 | Cart and Pricing                      | [SQ-03-cart-pricing.mmd](cart/SQ-03-cart-pricing.mmd)                                       | Order integration remains owned by A                                 |
| SQ-08 | CQRS index sync                       | [SQ-08-cqrs-index-sync.mmd](search/SQ-08-cqrs-index-sync.mmd)                               | Versioned outbox, projection, Elasticsearch                          |
| SQ-11 | Delivered order / tier / notification | [SQ-11-delivery-tier-notification.mmd](shipping/SQ-11-delivery-tier-notification.mmd)       | Cross-owner handoff sequence; C implements Pricing consumer only     |
| AC-03 | Pricing pipeline                      | [AC-03-pricing-pipeline.mmd](pricing/AC-03-pricing-pipeline.mmd)                            | Order from current user-provided rules                               |
| DB-01 | Catalog, Cart, Pricing data           | [DB-01-catalog-cart-pricing.mmd](catalog/DB-01-catalog-cart-pricing.mmd)                    | Own schemas/stores; dashed links are ID references, not FKs          |
| DB-02 | Elasticsearch document                | [DB-02-elasticsearch-product-document.mmd](search/DB-02-elasticsearch-product-document.mmd) | Search read-model document shape                                     |

These sources describe the current C implementation plus explicit owner handoffs. Render/review them with the assigned B-C reviewer before treating them as final deliverables.
