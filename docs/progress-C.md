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

- Hoàn tất SearchPort/API từ khóa, lọc category/brand/variant/giá, facet và
  phân trang cursor; cursor ràng buộc với bộ lọc/sort và backend nguồn.
- Consumer idempotent chiếu ProductCreated/ProductUpdated/PriceChanged vào
  schema PostgreSQL `search`; worker đẩy batch sang Elasticsearch `products-v1`
  và có job quản trị reindex.
- Redis cache có TTL cấu hình; Circuit Breaker chuyển Search sang PostgreSQL.
  Payload ES được kiểm tra tường minh; lỗi/cache hỏng có log, không biến thành
  kết quả rỗng thành công.
- `InventoryUpdated` và `ProductDeleted` không có contract đã duyệt trong mã
  hiện tại. Consumer bị tắt mặc định; lọc `inStock` trả 400 khi chưa bật.
  Payload đề xuất cho tồn kho ghi trong ADR-0008; xóa sản phẩm phụ thuộc ADR-0006.
- Kiểm tra cuối giai đoạn: API build, lint, ranh giới module, `git diff --check`
  và Prettier đều đạt; 24 unit tests tập trung cho Cart/Pricing/Search trong
  9 suites đạt.
- Chưa chạy kiểm thử đầu-cuối với PostgreSQL/Redis/RabbitMQ/Elasticsearch do
  máy không có container runtime. Chưa đo p95/500 req/s hay độ trễ đồng bộ
  Catalog → Search; không có số liệu hiệu năng để báo.
- Commit: `21d2c08` (projection/fallback), `d8c5227` (Elasticsearch indexer),
  `8314ac1` (cache/circuit breaker), `9258851` (API/wiring). Nhánh
  `copilot/catalog-g2-g4`.

## Giai đoạn 4 — Tính năng mở rộng, UI và bằng chứng kiến trúc

Đã hoàn tất triển khai; còn ghi rõ giới hạn kiểm chứng dưới đây.

- Catalog: đã đăng ký clone/create-bundle/read-bundle handlers và mở các route
  tương ứng; Redis caching proxy có TTL và invalidation sau update/delete.
- Pricing: calculator dùng chuỗi Decorator `BasePrice` → member discount →
  voucher → shipping; có test cho thứ tự áp dụng ngưỡng voucher.
- Search: thêm `CursorPageIterator` cho API iteration và worker reindex; đọc
  trang PostgreSQL theo keyset cursor.
- UI: có trang catalog/chi tiết, tìm kiếm, giỏ khách/đăng nhập, merge giỏ sau
  đăng nhập và các trang quản trị sản phẩm/voucher.
- Sau phản hồi về giao diện và catalog trống, đã làm mới storefront theo hướng
  editorial/responsive (trang chủ, catalog, tìm kiếm, chi tiết và product card
  dùng chung), thêm minh họa SVG cục bộ và lệnh `pnpm seed:demo` tạo dữ liệu qua
  Catalog command/query handlers. Compose hiện có 6 danh mục, 12 sản phẩm demo;
  chạy seed lại xác nhận tạo 0 sản phẩm mới và nhận diện đủ 12 sản phẩm đã có.
  Đây là dữ liệu demo, chưa phải bộ benchmark 2.000 sản phẩm trong quyết định
  kiến trúc và chưa có ảnh sản phẩm thật.
- Tài liệu: bổ sung canvas bounded-context, rationale các pattern, ADR-0009
  đến ADR-0011 và 14 nguồn sơ đồ Mermaid cùng SVG render.
- Smoke Compose ban đầu phát hiện lỗi CHECK constraint trong migration bundle
  và Nest cố inject tham số clock dạng function của Search. Đã sửa migration
  bằng constraint SQL có tên tường minh và khai báo clock qua DI token.
- Xác minh cuối: API/web production build, toàn workspace unit tests (41
  suites / 120 tests), API E2E (2 suites / 9 tests), lint, module boundaries,
  `git diff --check` và Prettier cho các source/docs thuộc thay đổi đều đạt.
- Compose hiện chạy healthy cho API, web, PostgreSQL, Redis, RabbitMQ,
  Elasticsearch và notification service; HTTP `/health` API và trang web đều
  trả 200. Migration đã chạy trên PostgreSQL của Compose.
- `pnpm format:check` toàn repo còn báo ba tệp ngoài thay đổi này:
  `apps/api/src/modules/catalog/domain/product.ts`,
  `apps/api/src/modules/catalog/infrastructure/catalog.repository.ts` và
  prompt do người dùng cung cấp; không chỉnh các tệp đó ngoài phạm vi.
- Chưa chạy Testcontainers integration suite hoặc benchmark tải/độ trễ; không
  có số liệu để khẳng định đạt 500 req/s hay SLA đồng bộ.
