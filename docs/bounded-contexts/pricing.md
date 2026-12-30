# Pricing bounded context

## Purpose and ownership

Pricing owns schema `pricing`: tier discount rules, voucher entitlement rules, account-bound voucher grants, monthly tier snapshots, freeship rules, and a member-tier projection fed by public events. It does not query Identity, Loyalty, Catalog, or Shipping tables.

## Inputs and public contract

`PricingPort.calculate()` gets current variants/list prices through `CatalogPort`, member tier through `MemberTierPort`, and may receive a trusted Shipping quote containing zone, base fee, billable package weight, and currency. The shipping context must come from the Shipping owner at checkout; browser-supplied zone/fee/weight must never be trusted. `PricingPort` also exposes voucher listing and reserve/release/confirm lifecycle methods for Order integration.

## Calculation order and invariants

1. Sum product lines.
2. Apply member discount.
3. Apply at most one ORDER voucher.
4. Receive Shipping's resolved zone, base fee, and billable package weight.
5. Add the configured per-zone surcharge for weight above 1 kg.
6. Apply zone/tier freeship threshold to the post-discount merchandise value.
7. Apply at most one SHIPPING voucher only to remaining shipping fee.
8. Return a complete breakdown and non-negative total.

Tier codes are `3=Bronze`, `2=Silver`, `1=Gold`, `0=Platinum`; lower numeric value means higher tier. Loyalty (D) owns spend classification: 3 below 2,000,000 VND; 2 from 2,000,000 to below 5,000,000; 1 from 5,000,000 to below 10,000,000; 0 from 10,000,000. Pricing consumes the returned tier and applies 0%, 2%, 4%, 5% respectively.

Freeship minimums by zone and tier (columns ordered 3 / 2 / 1 / 0):

| Zone |                  Minimum subtotal VND |
| ---- | ------------------------------------: |
| Z1   | 199,000 / 179,000 / 159,000 / 139,000 |
| Z2   | 299,000 / 269,000 / 239,000 / 209,000 |
| Z3   | 399,000 / 359,000 / 319,000 / 279,000 |
| Z4   | 599,000 / 539,000 / 479,000 / 419,000 |
| Z5   | 899,000 / 809,000 / 719,000 / 629,000 |

Monthly voucher grants by tier are `3: 1×15,000 shipping + 1×20,000 order`, `2: 2×20,000 shipping + 2×30,000 order`, `1: 3×30,000 shipping + 3×50,000 order`, `0: 4×50,000 shipping + 4×100,000 order`. Their minimum subtotals are 149,000/199,000; 199,000/299,000; 299,000/499,000; and 499,000/799,000 VND respectively. Grants are user-bound, expire 30 days after issuance, and can be reserved only while AVAILABLE. The user has not confirmed whether minimums are evaluated before or after member discount, so voucher entitlements seed inactive with no basis until an admin configures it. A full-freeship quote omits the shipping voucher from `appliedVouchers`; Order must not reserve/consume that code.

Shipping (B) owns zone resolution and standard ≤1 kg base fees: Z1 15,000; Z2 22,000; Z3 28,000; Z4 35,000; Z5 50,000 VND. Pricing owns the surcharge per kg above 1 kg; actual rates and rounding mode are not supplied yet.

The current code retains the best (lowest numeric) tier seen during a calendar month and grants only any additional quota on an upgrade, as confirmed by the project owner. Zone base fees and address resolution are Shipping-owned; the user confirmed that Pricing owns the surcharge per kg over 1 kg. Its per-zone amount and billing mode (exact fractional overage or round up each kg) are not yet supplied, so no production surcharge is seeded. An over-1-kg quote fails until an active zone rule is configured. Shipping supplies the trusted billable package weight. Voucher minimum treatment after discounts remains to be confirmed.

## Events

Pricing consumes UserRegistered and MemberTierChanged and stores a projection inside `pricing`. New registrations are mapped to tier 3 because the latest user-provided rule says zero spend is Bronze; the older PDF says zero is Bronze/tier 0 and conflicts. The Loyalty owner must align and version the public event payload before deployment.
