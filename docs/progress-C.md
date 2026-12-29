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

Chưa bắt đầu.

## Giai đoạn 3 — Search

Chưa bắt đầu.

## Giai đoạn 4 — Tính năng mở rộng, UI và bằng chứng kiến trúc

Chưa bắt đầu.
