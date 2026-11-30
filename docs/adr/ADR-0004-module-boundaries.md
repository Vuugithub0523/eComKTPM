# ADR-0004: Cưỡng chế ranh giới module bằng dependency-cruiser

- Trạng thái: Đã chấp nhận
- Ngày: 2026-11-30

## Bối cảnh

Quy ước "chỉ import module khác qua `index.ts`" rất dễ bị vi phạm khi nhiều người cùng thêm code. Review thủ công không đủ tin cậy và lỗi chỉ lộ ra khi đã ăn sâu vào mã nguồn.

## Quyết định

Dùng dependency-cruiser với một rule `error` cho mỗi module: mã trong `apps/api/src/modules/<module>/` không được trỏ tới file nội bộ của module khác; chỉ `modules/<other>/index.ts` là hợp lệ. CI chạy `pnpm check:boundaries`. Script kiểm tra còn chạy dependency-cruiser trên một fixture vi phạm cố ý trong `__boundary_fixtures__` và chỉ thành công khi rule thực sự bắt được vi phạm, tránh trường hợp cấu hình bị vô hiệu hóa mà CI vẫn xanh.

## Hệ quả

Vi phạm ranh giới làm CI đỏ ngay từ pull request. Fixture vi phạm cố ý phải được loại khỏi build, lint và lượt quét mã nguồn bình thường nhưng vẫn được giữ để kiểm tra rule. Khi thêm module mới, cần bổ sung tên module vào danh sách cấu hình dependency-cruiser và `MODULE_SCHEMAS`.
