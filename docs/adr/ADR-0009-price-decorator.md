# ADR-0009: Decorator chain for price calculation

- Status: Proposed
- Date: 2026-12-30

## Context

Pricing must apply base variant prices, member-tier discount, vouchers, and
shipping in a fixed order. A single calculator with more conditional branches
would make ordering harder to inspect and would couple each policy to all
other policies.

## Decision

Compose `BasePrice` with `MemberDiscountDecorator`, `VoucherDecorator`, and
`ShippingFeeDecorator`. The chain validates its inputs before calculation and
preserves the current policy and rounding rules.

## Consequences

The order is visible in the composition and each layer has one responsibility.
The trade-off is additional objects and a requirement for tests that prove the
order, especially voucher thresholds after member discount.
