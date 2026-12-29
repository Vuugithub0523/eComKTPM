# Pricing bounded context

## Responsibility and boundaries

Pricing obtains current unit prices using the public `CatalogPort`, applies the
configured member-tier discount, at most one voucher of each type, and asks
the public `ShippingPort` abstraction for a shipping quote. Pricing does not
read Elasticsearch or import another module's implementation.

## Policy configuration

`application/pricing.policy.ts` holds the editable development defaults:
member tiers, currency, shipping formula/free-shipping threshold, voucher hold
TTL, and sample voucher rules. Admin-created vouchers are persisted in the
`pricing` schema and can be listed, created, edited, or disabled through the
admin API.

`ConfiguredShippingPort` is an explicit temporary adapter for the Shipping
module, which is not yet available through a public port. Replace it with a
Shipping adapter when that module exports its contract.

## Pricing and voucher flow

- `POST /pricing/quote` returns a read-only quote and does not reserve voucher
  codes. The internal `PricingPort.calculate` used for order creation can hold
  chosen voucher types for the configured TTL.
- `UserRegistered` and `MemberTierChanged` update the local tier projection;
  event versions prevent an older tier event from overwriting a newer one.
- `PriceChanged` updates a monotonic price-event version projection. Quotes
  still read current prices through Catalog rather than this asynchronous
  projection.
- `OrderCreated` and `OrderCancelled` are consumed idempotently. The current
  OrderCreated contract does not include voucher codes, so Pricing only links a
  hold when a future compatible payload includes them; otherwise the hold
  expires. No existing event payload is changed.
- `VoucherIssued` is not emitted. Its proposed contract is documented in
  [`ADR-0007-voucher-issued-event.md`](../adr/ADR-0007-voucher-issued-event.md)
  and remains disabled under the current instruction.

## API

- `POST /pricing/quote` requires an authenticated user.
- `GET /pricing/admin/vouchers`, `POST /pricing/admin/vouchers`, and
  `PATCH /pricing/admin/vouchers/:code` require `pricing:write`.

The existing Order aggregate stores subtotal, discount, and total but has no
separate shipping fields. The quote exposes shipping fee/discount separately;
persisting those fields requires a coordinated Order contract change.

## Bounded Context Canvas

- **Domain:** authoritative checkout quote calculation and voucher rules.
- **Core concepts:** member tier, `VoucherRule`, `PriceBreakdown`, shipping
  quote.
- **Commands:** create/update voucher; order creation may reserve voucher types.
- **Queries:** calculate a quote from current Catalog prices and Shipping fee.
- **Upstream:** Catalog price port, member-tier events, Order events, and
  Shipping port.
- **Downstream:** Order calls `PricingPort`; the storefront uses the quote
  endpoint for display.
- **Consistency:** quotes read Catalog synchronously; tier and order
  projections are event-driven and versioned.
- **Policies:** apply base price, member discount, voucher, then shipping;
  never use Search prices for checkout.
