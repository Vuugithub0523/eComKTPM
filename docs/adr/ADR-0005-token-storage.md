# ADR-0005: Lưu token phía web trong localStorage

- Trạng thái: Đã chấp nhận
- Ngày: 2026-12-08

## Bối cảnh

Web chạy ở cổng 3000 và API ở cổng 3001, khác origin. Kế hoạch Identity (Vai D · Tuần 2) cần chốt nơi lưu access token 15 phút và refresh token 7 ngày cho đồ án. Hai lựa chọn chính:

1. `localStorage` — frontend gửi `Authorization: Bearer` và `refreshToken` trong body. Đơn giản, không cần CORS credentials hay CSRF token.
2. HttpOnly cookie — an toàn hơn trước XSS nhưng cần cấu hình CORS `credentials`, kiểm tra `Origin`, và cơ chế CSRF.

## Quyết định

Đồ án dùng `localStorage` cho cả access và refresh token, kèm ghi chú đánh đổi:

- Access token gửi qua header `Authorization: Bearer <token>`.
- Refresh token gửi trong body `POST /auth/refresh`; server chỉ lưu `sha256(token)`, xoay vòng mỗi lần dùng và phát hiện tái sử dụng để thu hồi cả family.
- Khi gặp `401`, client gọi `/auth/refresh` đúng một lần rồi thử lại request ban đầu; thất bại thì xóa token và về `/login`.
- Đăng xuất gọi `/auth/logout` để đưa `jti` của access token vào `identity.revoked_tokens` và thu hồi family refresh token, sau đó xóa `localStorage`.

Đây là lựa chọn có chủ đích cho phạm vi đồ án, không phải khuyến nghị production.

## Hệ quả

Lợi ích: luồng frontend gọn, không cần cookie cross-origin/CSRF, dễ kiểm thử bằng `curl` và các e2e hiện có.

Đánh đổi: bất kỳ lỗ hổng XSS nào cũng đọc được token. Giảm thiểu bằng access token ngắn hạn, refresh rotation + reuse detection, thu hồi `jti` khi logout, không render dữ liệu nhạy cảm từ JWT, và tránh script bên thứ ba. Khi triển khai thật nên chuyển sang HttpOnly cookie + CSRF hoặc BFF của Next.js; phía server đã tách `TokenIssuer`/`RevokedTokenWriter` nên thay đổi chỉ ảnh hưởng lớp trình bày và client.
