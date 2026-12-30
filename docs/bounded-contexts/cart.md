# Cart bounded context

## Purpose and ownership

Cart is a lightweight Redis write model. Keys are scoped by the authenticated JWT subject; clients cannot choose another user's cart ID. The value stores variant IDs and positive integer quantities. Cart owns no PostgreSQL product/pricing tables and has no cross-schema foreign keys.

## Public contract and interactions

`CartPort` is exported from `modules/cart/index.ts`. The HTTP adapter supports get, add/replace quantity, remove, clear, and quote. Quote calls `PricingPort.calculate()` with the cart items and selected voucher codes; Cart never reads Pricing tables. Pricing resolves current variant prices through `CatalogPort`.

The current repository has no typed Shipping quote port. Therefore the Cart quote is a merchandise/discount estimate with no shipping context; its `shippingFee` is zero and `total` must not be presented as a final checkout amount. B must first expose a trusted address-to-zone/base-fee/billable-weight contract, and A must pass that quote to Pricing during checkout. The browser must not supply or override those shipping values.

Cart does not reserve inventory and does not assert variant ownership or availability. Those checks belong to Catalog/Pricing and Order/Inventory at checkout. Guest-cart merge is not implemented; authenticated-only behavior follows the current Identity contract.

## Invariants and events

- User identity comes from the validated token, not request body fields.
- Each cart has at most one quantity per variant ID; setting a quantity replaces the old value.
- Invalid or non-positive quantities are rejected.
- Cart currently emits no domain events.
