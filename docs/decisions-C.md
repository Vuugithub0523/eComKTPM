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
- **Chọn:** giữ các giá trị trong `pricing.policy.ts`, không rải số vào
  handlers. Mặc định phát triển: Đồng 0%, Bạc 3%, Vàng 7%, Bạch Kim 10%;
  voucher theo cấu hình, cước theo khoảng cách và ngưỡng freeship cấu hình.
- **Lý do:** cho phép nhóm thay chính sách mà không sửa luồng CQRS.
- **Đổi lại:** chỉnh policy mặc định hoặc inject cấu hình môi trường ở bước vận
  hành; cần rà lại thứ tự áp dụng theo ADR-003.

## Cart Redis

- **Vấn đề:** key và thời hạn sống chưa được chốt trong tài liệu.
- **Chọn:** `cart:{userId}` cho tài khoản, `cart:guest:{guestId}` cho khách;
  guest ID là UUID ngẫu nhiên, TTL mặc định 30 ngày đặt trong cấu hình.
- **Lý do:** không đưa dữ liệu cá nhân vào key và giữ key phù hợp đề xuất ở
  bounded context.
- **Đổi lại:** đổi cấu hình TTL; đổi cách đặt key cần migration/dual-read ngắn
  hạn để không làm mất giỏ hiện có.

## Search

- **Vấn đề:** Search là read model bất đồng bộ và cấu hình triển khai có thể
  thiếu Elasticsearch.
- **Chọn:** Postgres là fallback; Elasticsearch dùng để tìm kiếm thường ngày.
  Circuit breaker mở thì bỏ qua Elasticsearch và trả truy vấn Postgres.
- **Lý do:** đáp ứng fallback mà không làm Catalog phụ thuộc Search.
- **Đổi lại:** ngưỡng circuit breaker, timeout và thời hạn cache đặt trong
  cấu hình; cần đo lại độ trễ khi thay đổi.

## Event và phụ thuộc ngoài phần C

- **Vấn đề:** một số payload đầu vào chưa mang đủ thông tin để liên kết chặt
  voucher với đơn hoặc định giá cước theo địa chỉ.
- **Chọn:** không đổi payload hiện có; dùng Port/config ở phần C và để event
  contract bổ sung ở trạng thái đề xuất nếu cần.
- **Lý do:** không sửa module A/B/D và không tự đổi contract sự kiện.
- **Đổi lại:** nhóm có thể duyệt event mới hoặc mở rộng Port trong một thay đổi
  tương thích ngược.
