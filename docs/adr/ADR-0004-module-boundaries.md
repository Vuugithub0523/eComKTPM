# ADR-0004: Cưỡng chế ranh giới module bằng dependency-cruiser

- Trạng thái: Đã chấp nhận
- Ngày: 2026-11-30

## Bối cảnh

Quy ước "chỉ import module khác qua `index.ts`" rất dễ bị vi phạm khi nhiều người cùng thêm code. Review thủ công không đủ tin cậy và lỗi chỉ lộ ra khi đã ăn sâu vào mã nguồn.

## Quyết định

Dùng dependency-cruiser với một rule `error` cho mỗi module: mã trong `apps/api/src/modules/<module>/` không được trỏ tới file nội bộ của module khác; chỉ `modules/<other>/index.ts` là hợp lệ, ngoại trừ adapter `testing/` chỉ được dùng từ file test. CI chạy `pnpm check:boundaries`. Script xác nhận bằng fixture vi phạm rằng cả hai quy tắc vẫn thực sự hoạt động.

Các adapter giả của module được đặt trong `modules/<module>/testing/` để test có thể chạy độc lập. Chỉ file test được import các adapter này; mã chạy thật không được phụ thuộc vào `testing/`.

## Hệ quả

Vi phạm ranh giới làm CI đỏ ngay từ pull request. Fixture vi phạm cố ý phải được loại khỏi build, lint và lượt quét mã nguồn bình thường nhưng vẫn được giữ để kiểm tra rule. Khi thêm module mới, cần bổ sung tên module vào danh sách cấu hình dependency-cruiser và `MODULE_SCHEMAS`.
