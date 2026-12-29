# Quyết định triển khai của người C

Tài liệu này ghi lại các mặc định triển khai có thể đổi mà không cần sửa hợp
đồng sự kiện đã công bố. Giá trị nghiệp vụ chưa được tài liệu gốc định lượng
được đặt trong cấu hình riêng và cần nhóm xác nhận trước khi dùng production.

## Catalog: xóa sản phẩm

- **Vấn đề:** mục CRUD yêu cầu xóa, nhưng hợp đồng sự kiện hiện tại không có
  `ProductDeleted`.
- **Chọn:** soft delete (`deleted_at`), tăng `version`, không phát event xóa.
  Đề xuất event riêng nằm trong ADR-0006, mặc định chưa bật.
- **Lý do:** giữ lịch sử và khóa ngoại, không tự ý đổi contract.
- **Đổi lại:** sau khi nhóm duyệt ADR, thêm contract và consumer Search /
  Inventory; phát event trong cùng transaction với soft delete.

## Pricing: giá trị mặc định có thể chỉnh

- **Vấn đề:** tài liệu quy định thứ tự giảm giá nhưng chưa cho tỷ lệ từng hạng,
  mức cước, ngưỡng miễn phí, hay điều kiện voucher cụ thể.
- **Chọn:** giữ các giá trị trong
  `apps/api/src/modules/pricing/application/pricing.policy.ts`, không rải số
  vào handlers. Mặc định phát triển: Đồng 0%, Bạc 3%, Vàng 7%, Bạch Kim 10%;
  cước `15.000 VND + 2.500 VND/km`, khoảng cách mặc định 5 km, freeship từ
  `500.000 VND`; voucher mẫu WELCOME10 giảm 10% tối đa 50.000 VND từ đơn
  200.000 VND và FREESHIP20 giảm tối đa 20.000 VND từ đơn 100.000 VND.
- **Lý do:** cho phép nhóm thay chính sách mà không sửa luồng CQRS.
- **Đổi lại:** chỉnh policy mặc định hoặc inject cấu hình môi trường ở bước vận
  hành; cần rà lại thứ tự áp dụng theo ADR-003.
- **Giới hạn hiện tại:** adapter Shipping dùng công thức cấu hình tạm thời; Order
  chưa lưu riêng phí ship. Payload `OrderCreated` hiện không có voucher code,
  nên hold chỉ được liên kết nếu event tương lai có field tương thích; mặc định
  hold tự hết hạn sau 900 giây.

## Pricing: event VoucherIssued

- **Vấn đề:** prompt gốc yêu cầu Pricing phát `VoucherIssued`, nhưng contract
  này chưa tồn tại và yêu cầu mới không cho bật event mới khi chưa duyệt.
- **Chọn:** chỉ ghi đề xuất trong ADR-0007; không thêm contract hoặc phát event.
- **Lý do:** giữ nguyên các event payload đã có và tuân thủ mặc định tắt event
  mới.
- **Đổi lại:** sau khi nhóm duyệt payload và consumer, triển khai qua outbox
  trong một thay đổi riêng.

## Cart Redis

- **Vấn đề:** key và thời hạn sống chưa được chốt trong tài liệu.
- **Chọn:** `cart:{userId}` cho tài khoản, `cart:guest:{guestId}` cho khách;
  guest ID là UUID ngẫu nhiên, TTL mặc định 30 ngày đặt trong cấu hình.
- **Gộp giỏ:** cộng số lượng theo `variantId`, rồi xóa guest key trong một
  script Redis atomic; variant không còn trong Catalog làm toàn bộ thao tác
  merge thất bại để người dùng không mất giỏ.
- **Lý do:** không đưa dữ liệu cá nhân vào key và giữ key phù hợp đề xuất ở
  bounded context.
- **Đổi lại:** đổi cấu hình TTL; đổi cách đặt key cần migration/dual-read ngắn
  hạn để không làm mất giỏ hiện có.

## Search

- **Vấn đề:** Search là read model bất đồng bộ và cấu hình triển khai có thể
  thiếu Elasticsearch.
- **Chọn:** sự kiện Catalog cập nhật projection trong schema `search`;
  Elasticsearch index `products-v1` được đồng bộ nền từ projection đó. Search
  dùng Postgres khi Elasticsearch lỗi hoặc circuit breaker mở.
- **Cursor:** dùng keyset ổn định theo score/giá/tên và ID; cursor gắn với bộ
  lọc/sort và nguồn kết quả, không nhận offset.
- **Cache:** kết quả tìm kiếm đặt trong Redis 60 giây mặc định; lỗi cache được
  ghi log và truy vấn nguồn vẫn tiếp tục.
- **Circuit breaker:** mở sau 3 lỗi liên tiếp, thử lại sau 10 giây; giá trị,
  timeout Elasticsearch 1.200 ms, TTL cache và chu kỳ index 1.000 ms có thể đổi
  qua `.env`.
- **Lý do:** đáp ứng fallback mà không làm Catalog phụ thuộc Search.
- **Đổi lại:** ngưỡng circuit breaker, timeout và thời hạn cache đặt trong
  cấu hình; cần đo lại độ trễ khi thay đổi.
- **Giới hạn dữ liệu:** event sản phẩm hiện không chứa mô tả, SKU hoặc ID danh
  mục; Search lập chỉ mục tên, thương hiệu, tên danh mục, biến thể/giá và ảnh.
  Trang chi tiết vẫn phải đọc Catalog, không dùng Elasticsearch làm nguồn giá.
- **Xóa mềm:** `ProductDeleted` chưa được công bố. Consumer Search có thể bật
  bằng `SEARCH_PRODUCT_DELETED_EVENTS_ENABLED` sau khi nhóm duyệt ADR-0006;
  mặc định tắt. Cho tới lúc đó sản phẩm đã xóa mềm có thể còn trong kết quả.
- **Tồn kho:** `InventoryUpdated` chưa có payload trong shared contracts.
  Consumer có cấu hình tắt mặc định; payload đề xuất nằm ở ADR-0008 và cần
  Inventory/nhóm xác nhận trước khi bật.
- **Reindex:** job quản trị đánh dấu các tài liệu PostgreSQL cần đồng bộ lại
  sang Elasticsearch; PostgreSQL Search projection vẫn được phục hồi bằng
  replay event nếu chính projection bị mất.

## Event và phụ thuộc ngoài phần C

- **Vấn đề:** một số payload đầu vào chưa mang đủ thông tin để liên kết chặt
  voucher với đơn hoặc định giá cước theo địa chỉ.
- **Chọn:** không đổi payload hiện có; dùng Port/config ở phần C và để event
  contract bổ sung ở trạng thái đề xuất nếu cần.
- **Lý do:** không sửa module A/B/D và không tự đổi contract sự kiện.
- **Đổi lại:** nhóm có thể duyệt event mới hoặc mở rộng Port trong một thay đổi
  tương thích ngược.

## Patterns trong mã

- **Composite — `CategoryNode`, `CatalogBundle`:** biểu diễn cây danh mục và
  bộ sản phẩm như cấu trúc có thể duyệt qua một API thống nhất. Tách riêng
  từng loại sẽ làm lặp thao tác duyệt/render; đánh đổi là phải dựng cây từ các
  hàng phẳng và tải component của bundle.
- **Decorator — `BasePrice`, `MemberDiscountDecorator`, `VoucherDecorator`,
  `ShippingFeeDecorator`:** áp dụng tuần tự chính sách giá mà không dồn thêm
  nhánh điều kiện vào một hàm lớn. Đánh đổi là có nhiều lớp và phải kiểm thử
  thứ tự áp dụng.
- **Proxy — `CachingCatalogProxy`, `SearchClientProxy`:** giảm truy vấn
  Catalog lặp lại và bảo vệ Search bằng circuit breaker/fallback. Gọi thẳng
  repository đơn giản hơn nhưng không có cache/fallback; đổi lại cache giá có
  cửa sổ cũ tối đa 60 giây nếu Redis không nhận invalidation.
- **Flyweight — `AttributePool`:** tái sử dụng chuỗi brand/color/size đã chuẩn
  hóa thay vì giữ nhiều bản sao. Đánh đổi là pool có giới hạn và không thay
  thế dữ liệu chuẩn hóa trong PostgreSQL.
- **Prototype — `cloneProduct`:** nhân bản cấu hình sản phẩm trong khi cấp ID,
  SKU và timestamp mới. Tạo sản phẩm mới bằng cách chép field ở controller dễ
  bỏ sót invariant; đổi lại cần giữ logic clone đồng bộ khi aggregate đổi.
- **Iterator — `CursorPageIterator`:** duyệt các trang Search và batch reindex
  theo cursor, không tải tất cả vào bộ nhớ hoặc tự lặp cursor ở mỗi caller.
  Đánh đổi là iterator có state và sẽ báo lỗi nếu backend không tiến cursor.
