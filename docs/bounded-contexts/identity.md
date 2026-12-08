# Identity

## Mục đích

Identity trả lời hai câu hỏi: ai đang gọi API và họ được phép làm gì. Module là upstream của mọi module khác qua claims trong JWT, không phụ thuộc module nào.

## Ngôn ngữ chung

User, Role, Permission, AccessToken, RefreshToken, Family (chuỗi refresh token của cùng một lần đăng nhập).

## Aggregate và bất biến

- `User` (root): giữ `Email`, `PasswordHash`, `RoleName`, `UserStatus`. Email duy nhất không phân biệt hoa thường; tài khoản `DISABLED` không đăng nhập được.
- `RefreshToken`: có `rotate()` và `revoke()`. Token đã xoay vòng không dùng lại được; dùng lại token `ROTATED` sẽ thu hồi cả family.
- `Role`: dữ liệu tham chiếu `CUSTOMER`/`ADMIN` kèm danh sách permission, seed bằng migration.

Không bao giờ lưu mật khẩu gốc hay refresh token gốc: mật khẩu băm bằng scrypt, refresh token chỉ lưu `sha256`.

## Dữ liệu (schema `identity`)

| Bảng                         | Vai trò                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| `roles`                      | `name` + `permissions text[]`, seed `CUSTOMER`/`ADMIN`                             |
| `users`                      | `id`, `email` unique, `password_hash`, `role_name`, `status`                       |
| `refresh_tokens`             | hash, `family_id`, `access_jti`, hạn dùng, trạng thái `ACTIVE`/`ROTATED`/`REVOKED` |
| `revoked_tokens`             | `jti` access token bị thu hồi tới `expires_at`                                     |
| `outbox`, `processed_events` | hạ tầng messaging dùng chung                                                       |

## API

| Method | Path             | Bảo vệ    | Kết quả                                              |
| ------ | ---------------- | --------- | ---------------------------------------------------- |
| POST   | `/auth/register` | công khai | 201 `{ id, email }`; 409 email trùng                 |
| POST   | `/auth/login`    | công khai | 200 `{ accessToken, refreshToken, expiresIn, user }` |
| POST   | `/auth/refresh`  | công khai | 200 cặp token mới; 401 khi hết hạn/tái sử dụng       |
| POST   | `/auth/logout`   | Bearer    | 204, thu hồi `jti` và family                         |
| GET    | `/auth/me`       | Bearer    | 200 `{ id, email, roles, permissions }`              |

## Permission

`CUSTOMER`: `catalog:read`, `cart:write`, `order:read`, `order:write`, `payment:write`, `profile:write`.

`ADMIN`: toàn bộ của CUSTOMER cộng `catalog:write`, `inventory:write`, `pricing:write`, `order:manage`, `stats:read`, `user:manage`.

Permission chỉ trả lời "được gọi loại endpoint này không"; quy tắc sở hữu dữ liệu (ví dụ chỉ hủy đơn của mình) do module nghiệp vụ kiểm tra bằng `claims.sub`.

## Event

`UserRegistered` được ghi vào `identity.outbox` trong cùng transaction với `users`; payload `{ userId, email, initialTier }`. Theo ADR-002 của repo, `initialTier = 3` là hạng Đồng mặc định.

## Pattern

- Chain of Responsibility: `shared/auth` (JWT → kiểm tra thu hồi `jti` → permission).
- Mediator: controller gửi `Command`/`Query` qua `CommandBus`/`QueryBus`.
- Singleton: `JwtService`, `KNEX` và các repository do Nest DI quản lý.

## Kiểm thử

| ID  | Nội dung                                              | Mức         | Trạng thái |
| --- | ----------------------------------------------------- | ----------- | ---------- |
| T01 | Đăng ký hợp lệ tạo 1 user + 1 outbox `UserRegistered` | integration | đạt        |
| T02 | Email khác hoa thường bị 409                          | integration | đạt        |
| T03 | 10 đăng ký đồng thời cùng email, đúng 1 thành công    | integration | đạt        |
| T04 | Outbox lỗi giữa chừng thì rollback user               | integration | đạt        |
| T05 | Mật khẩu 7/129 ký tự bị từ chối                       | unit        | đạt        |
| T06 | Sai mật khẩu và email không tồn tại cùng một lỗi 401  | e2e         | đạt        |
| T07 | Đăng nhập đúng trả token và hồ sơ                     | e2e         | đạt        |
| T08 | Refresh xoay vòng, token cũ `ROTATED`                 | e2e         | đạt        |
| T09 | Dùng lại refresh token thu hồi cả family              | e2e         | đạt        |
| T10 | Logout thu hồi access token hiện tại                  | e2e         | đạt        |
| T11 | Token sai chữ ký/hết hạn bị 401                       | unit        | đạt        |
| T12 | Thiếu permission bị 403                               | unit        | đạt        |
| T13 | Thiếu Bearer hoặc header sai định dạng bị 401         | unit        | đạt        |
| T14 | Duyệt route: chỉ `logout`/`me` được guard             | unit        | đạt        |
| T15 | Tài khoản `DISABLED` không đăng nhập được             | unit/e2e    | đạt        |

## Cấu hình

`JWT_SECRET` tối thiểu 32 ký tự, `JWT_ACCESS_TTL_SECONDS=900`, `JWT_REFRESH_TTL_DAYS=7`, `ADMIN_EMAIL`/`ADMIN_PASSWORD` để tạo admin đầu tiên khi khởi động (idempotent).
