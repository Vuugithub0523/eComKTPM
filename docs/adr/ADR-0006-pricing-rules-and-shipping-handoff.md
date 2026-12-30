# ADR-0006: Pricing rules and Shipping handoff

- Status: Accepted for the C implementation; Shipping and Order integration contracts remain pending owner review
- Date: 2026-12-08

## Context

The project PDF describes tier `0` as Bronze, while the project owner later supplied the opposite numeric mapping and exact discounts, voucher quotas, freeship thresholds, and Shipping zone fees. Shipping is assigned to B; Pricing is assigned to C. The existing Order path currently asks Pricing for a quote without a Shipping quote, and does not persist the full PriceBreakdown or manage voucher reservation lifecycle.

## Decision

Use the latest owner-provided member mapping and rule values in a data-driven Pricing seed. Treat zone and base fee as a Shipping-owned quote input. Pricing applies the user-specified order: member discount, ORDER voucher, freeship by zone/tier, then SHIPPING voucher. A full freeship result does not include a shipping voucher in `appliedVouchers`.

The member classification owned by Loyalty is: tier 3 below 2,000,000 VND; tier 2 from 2,000,000 to below 5,000,000; tier 1 from 5,000,000 to below 10,000,000; tier 0 from 10,000,000. Discounts are 0%, 2%, 4%, and 5%. Shipping's ≤1 kg standard base fees are Z1 15,000, Z2 22,000, Z3 28,000, Z4 35,000, Z5 50,000 VND. The zone/tier freeship matrix and voucher values/quotas are recorded in `docs/bounded-contexts/pricing.md` and seeded from owner-provided values.

The Pricing port grows additively to accept up to two voucher codes and an optional Shipping quote and to expose account voucher lifecycle methods. Existing `voucherCode` remains supported for compatibility. Do not open a new TCP listener; the application remains a modular monolith on port 3001.

## Consequences

- C supplies tier and freeship rules, voucher entitlements, and the configurable per-zone surcharge for weight over 1 kg. B must expose an approved public quote contract resolving address to zone/base fee and supplying billable package weight. The given zone base fees apply only to standard shipments up to 1 kg.
- A must call Pricing with both selected voucher codes and the trusted Shipping quote, store the complete breakdown including applied voucher codes, reserve only applied vouchers, confirm on successful order completion, and release on cancellation/timeout/failure. No Order/Payment/Saga code is changed here.
- D must align UserRegistered/MemberTierChanged payload semantics to `3=Bronze ... 0=Platinum` and review the additive `MemberTierPort` contract.
- Same-month upgrades retain all vouchers already issued and add only the difference up to the new tier's quota; downgrades do not revoke issued vouchers. This is confirmed by the project owner.
- No numerical over-1-kg surcharge or rounding mode was supplied. Pricing supports per-zone `EXACT` or `CEIL` configuration, leaves those rules inactive, and rejects an over-1-kg quote until configured.
- Exact treatment of voucher minimums after discounts and address-to-zone mapping remain owner decisions; C does not guess either.
- The project owner confirmed `3004`–`3007` are assignment/interface labels inside the modular monolith, not TCP ports. The API remains on `:3001`.
