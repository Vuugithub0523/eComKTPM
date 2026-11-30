# Đóng góp

## Quy trình nhánh

- Dùng trunk-based development: `main` luôn ở trạng thái có thể tích hợp; tạo nhánh ngắn hạn từ `main` và xóa sau khi merge.
- Không duy trì nhánh phát triển dài hạn hoặc gom nhiều chủ đề độc lập vào một pull request.
- Tạo pull request nhỏ, mục tiêu khoảng 400 dòng thay đổi trở xuống. Nếu vượt ngưỡng, chia theo lát cắt có thể review độc lập.
- Cần ít nhất một người khác review và approve trước khi merge.
- Ưu tiên merge thường xuyên sau khi CI xanh; không force-push lên nhánh dùng chung.

## Thay đổi module

- Nghiệp vụ của module thuộc `apps/api/src/modules/<module>/`; không đặt domain model trong `shared`.
- Chỉ import module khác thông qua `modules/<module>/index.ts`.
- Giữ chi tiết domain, application và infrastructure nội bộ module.
- Mỗi module sở hữu schema PostgreSQL và migration riêng.
- Không tạo foreign key giữa các schema. Liên kết module qua port hoặc event contract.
- Thêm event dùng chung bằng type trong `shared/events`, có envelope version và correlation ID.
- Việc ghi aggregate và outbox phải nằm trong cùng transaction. Consumer phải xử lý qua cùng transaction đã ghi `processed_events`.

## Kiểm tra trước khi PR

```sh
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm test
pnpm check:boundaries
pnpm test:integration
pnpm build
```

Integration tests cần Docker. CI còn build và khởi động toàn bộ Compose stack rồi chạy k6 smoke test API.

## Nội dung pull request

Mô tả mục tiêu, quyết định kiến trúc có liên quan, cách kiểm thử và các giới hạn còn lại. Nếu thay đổi quyết định kiến trúc đáng kể, thêm ADR ngắn trong `docs/adr/`. Không đưa secrets hoặc file `.env` vào commit.

## Commit

Commit theo từng thay đổi có ý nghĩa, dùng tiền tố dễ đọc như `feat:`, `fix:`, `test:`, `docs:` hoặc `chore:`. Không trộn format toàn repo hay thay đổi không liên quan vào commit nghiệp vụ.
