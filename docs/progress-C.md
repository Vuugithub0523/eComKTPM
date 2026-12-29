# Tiến độ phần việc người C

## Giai đoạn 1 — Catalog nền

- Hoàn tất migration `catalog`, aggregate Product/Variant, cây Category,
  CRUD có bảo vệ quyền, `CatalogPort` và outbox cùng transaction.
- Chốt xóa mềm bằng `deleted_at`; chưa phát `ProductDeleted` khi ADR còn chờ
  nhóm duyệt.
- Ghi bounded context, đề xuất Redis key và cách tạo dữ liệu mẫu trong
  `docs/bounded-contexts/catalog.md`.
- Kiểm tra: API build, lint, kiểm tra ranh giới module, Prettier và 6 unit /
  controller tests đều đạt.
- Kiểm thử Testcontainers cho persistence/outbox đã được viết nhưng không chạy
  được trong máy hiện tại vì không tìm thấy container runtime.
- Commit: `c107bc3` (`feat(catalog): implement catalog foundation`), nhánh
  `copilot/catalog-g2-g4`.

## Giai đoạn 2 — Cart và Pricing

- Hoàn tất Cart Redis hash, TTL cấu hình, CRUD cho tài khoản/guest, kiểm tra
  variant qua `CatalogPort` và merge guest-cart atomically.
- Hoàn tất PricingPort, tier discount, voucher hai loại, CRUD quản trị voucher,
  hold TTL, projection idempotent cho các event đã có và ShippingPort adapter
  cấu hình tạm.
- Không đổi payload event và chưa phát `VoucherIssued`; đã ghi ADR đề xuất.
- Làm tròn subtotal trước khi hỏi Shipping để khớp quy tắc làm tròn của
  calculator.
- Kiểm tra sau thay đổi mới nhất: API build, lint, ranh giới module và 11 unit
  tests trong 4 suites đều đạt; `git diff --check` sạch.
- Prettier kiểm tra Cart/Pricing và các tệp Catalog liên quan: đạt.
- Chưa có container runtime để chạy kiểm thử Redis/PostgreSQL/RabbitMQ đầu-cuối;
  `OrderCreated` hiện không mang voucher code nên reservation chỉ tự hết hạn
  nếu event không có field tương thích.
- Commit: `ab9bbb5` (Cart), `2c15d16`, `9afecbb`, `2b0f027`, `81f61af`
  (Pricing). Nhánh `copilot/catalog-g2-g4`.

## Giai đoạn 3 — Search

Đang triển khai; sẽ ghi kết quả và commit sau khi hoàn tất kiểm tra giai đoạn.

## Giai đoạn 4 — Tính năng mở rộng, UI và bằng chứng kiến trúc

Chưa bắt đầu.
