# ADR-0006: Product deletion event

- Trạng thái: Đề xuất chờ nhóm duyệt
- Ngày: 2026-11-30

## Bối cảnh

Catalog cần hỗ trợ xóa sản phẩm, nhưng hợp đồng sự kiện hiện tại chưa định
nghĩa `ProductDeleted`. Catalog đã chọn xóa mềm bằng `deleted_at`, tăng
`version` và không phát sự kiện xóa trước khi nhóm thống nhất hợp đồng.

## Đề xuất

Sau khi nhóm duyệt, Catalog phát `ProductDeleted` qua transactional outbox với
payload:

```json
{
  "productId": "uuid",
  "version": 2
}
```

Sự kiện chỉ được ghi cùng transaction đánh dấu xóa mềm. Consumer bỏ qua sự kiện
có version không mới hơn projection hiện tại.

## Consumer cần phối hợp

- **Search**: xóa sản phẩm và các biến thể khỏi search projection.
- **Inventory**: ngừng cung cấp biến thể đã xóa cho lượt đặt mới; giữ lại dữ
  liệu tồn kho và reservation lịch sử để không làm mất tính toàn vẹn đơn hàng.

Nhóm Search và Inventory cần xác nhận cách xử lý các đơn hàng đang giữ chỗ trước
khi chấp thuận hợp đồng. Sự kiện hiện chưa được phát và chưa được thêm vào shared
event contracts.

## Hệ quả

Trước khi chấp thuận, API xóa chỉ cập nhật `deleted_at` và tăng version. Sau khi
chấp thuận, cần bổ sung contract dùng chung, consumer idempotent cho Search và
Inventory, cùng kiểm thử tích hợp outbox.
