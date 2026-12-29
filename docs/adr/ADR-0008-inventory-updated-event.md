# ADR-0008: InventoryUpdated payload for Search

- Trạng thái: Đề xuất chờ Inventory/nhóm duyệt; consumer tắt mặc định
- Ngày: 2026-03-16

## Bối cảnh

Yêu cầu Search cần lọc trạng thái còn hàng, nhưng `InventoryUpdated` chưa có
trong shared event contracts và repository hiện chưa có payload được chốt.
Không thể bật consumer dựa trên một giả định không tương thích.

## Đề xuất payload

```json
{
  "variantId": "uuid",
  "version": 4,
  "availableQuantity": 8
}
```

`version` tăng đơn điệu theo variant. Search bỏ qua phiên bản cũ, lưu số lượng
trong schema Search và cập nhật phiên bản tài liệu Elasticsearch. Không thêm
contract vào shared events hoặc đăng ký queue cho tới khi nhóm duyệt.

## Cách bật sau khi duyệt

1. Inventory và nhóm xác nhận tên trường, đơn vị, version scope và semantics khi
   reservation thay đổi.
2. Bổ sung contract/producer trong thay đổi của chủ module Inventory.
3. Bật `SEARCH_INVENTORY_EVENTS_ENABLED=true` qua cấu hình triển khai.
4. Chạy contract/integration tests với producer và Search consumer.

Cho tới lúc đó biến cấu hình mặc định `false`.
