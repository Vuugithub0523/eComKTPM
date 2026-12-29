# ADR-0007: VoucherIssued event contract

- Trạng thái: Đề xuất, mặc định tắt
- Ngày: 2026-12-29

## Bối cảnh

Pricing needs to communicate newly issued member vouchers, but shared event
contracts currently do not define `VoucherIssued`. The current task explicitly
requires new events to remain proposals and disabled by default.

## Đề xuất

After group approval, publish a versioned `VoucherIssued` event from Pricing's
transactional outbox with `userId`, `voucherCode`, `voucherType`, `issuedAt`,
and `expiresAt`. Consumers should process it idempotently and ignore a
duplicate issue for the same user and voucher code.

## Trạng thái triển khai

No `VoucherIssued` event contract or publisher has been added. Pricing voucher
CRUD and quote calculation work without issuing vouchers through events.

## Hệ quả

The group must confirm the payload, ownership semantics, and which consumers
need this event before it is added to shared contracts or enabled.
