# Search bounded context

## Mục đích và biên giới

Search cung cấp truy vấn từ khóa, lọc thuộc tính/giá, facet và phân trang cursor.
Đây là read model bất đồng bộ; Catalog vẫn là nguồn dữ liệu chính và Pricing
không đọc giá từ Search. Search không truy cập bảng của Catalog hay module khác.

## Mô hình dữ liệu

- `search.product_documents`: projection PostgreSQL từ ProductCreated,
  ProductUpdated và PriceChanged; giữ phiên bản nguồn cùng phiên bản index.
- `search.variant_inventory`: projection tồn kho theo variant, chỉ được cập
  nhật khi consumer InventoryUpdated được bật sau khi thống nhất contract.
- Elasticsearch `products-v1`: bản sao có thể dựng lại từ PostgreSQL projection.
- Redis `search:results:<sha256>`: cache kết quả/cursor với TTL mặc định 60 giây.

Tìm kiếm văn bản dựa trên tên, thương hiệu và tên danh mục. Event hiện có không
cung cấp mô tả, SKU hoặc category ID; dữ liệu chi tiết phải lấy từ Catalog.

## Luồng

1. Consumer chung của D nhận ProductCreated/ProductUpdated/PriceChanged.
2. Cập nhật PostgreSQL projection và idempotency record trong cùng transaction.
3. Worker index theo batch, đánh dấu `indexed_version` chỉ sau khi Elasticsearch
   chấp nhận ghi.
4. Search API thử Elasticsearch; circuit breaker chuyển truy vấn sang Postgres
   khi lỗi. Kết quả được cache trong Redis.
5. Endpoint quản trị reindex đánh dấu projection PostgreSQL cần gửi lại qua job.

`ProductDeleted` và `InventoryUpdated` chưa được bật mặc định vì event/payload
chưa được nhóm chấp thuận; xem ADR-0006 và ADR-0008.
Yêu cầu lọc `inStock` trả 400 cho tới khi cấu hình Inventory events được bật,
thay vì trả kết quả không đầy đủ.

## API công khai

- `GET /search`: từ khóa, category, brand, color, size, khoảng giá, in-stock,
  sort và cursor.
- `POST /search/admin/reindex`: xếp lại toàn bộ projection cho worker đồng bộ;
  cần quyền `catalog:write`.
- `SearchPort` là API công khai duy nhất cho module gọi Search.
- `SearchPort.iterate` exposes an async cursor iterator for callers that need
  to consume successive pages; `CursorPageIterator` is also used by the
  reindex worker to drain PostgreSQL batches without loading the entire
  projection into memory.

## Bounded Context Canvas

- **Domain:** product discovery over a rebuildable read model.
- **Core concepts:** `ProductDocument`, cursor-bound `SearchResult`, facets,
  and index version.
- **Commands:** request full reindex; Catalog product/price events update the
  PostgreSQL projection.
- **Queries:** keyword, attribute/price filters, facets, sorting, and cursor
  pages.
- **Upstream:** Catalog events; Inventory updates remain disabled until its
  event contract is approved.
- **Downstream:** storefront and future consumers use `SearchPort`.
- **Consistency:** projection and Elasticsearch indexing are asynchronous;
  PostgreSQL is the fallback and recovery source.
- **Policies:** never use Search as the source for product details or prices;
  consumers are idempotent and reject older versions.

## Đánh đổi

Elasticsearch cho full-text/ranking và facet nhanh, nhưng cập nhật trễ hơn
Catalog. Postgres projection bảo đảm tìm kiếm còn hoạt động khi Elasticsearch
không sẵn sàng; đổi lại độ trễ và năng lực chịu tải phải được đo trên môi trường
có PostgreSQL, Redis, RabbitMQ và Elasticsearch thật.
