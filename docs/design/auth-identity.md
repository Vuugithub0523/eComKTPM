# Thiết kế Identity: đăng ký và đăng nhập hoàn chỉnh

> Bản triển khai hiện tại bám theo kế hoạch "Module Identity" của Vai D: scrypt thay Argon2id, hai role `CUSTOMER`/`ADMIN`, không xác minh email, và lưu token phía web trong `localStorage` (xem `docs/adr/ADR-0005-token-storage.md`). Tài liệu này giữ lại như tham chiếu thiết kế đầy đủ cho giai đoạn sau.

- Trạng thái: Kế hoạch thiết kế
- Phạm vi: khách hàng (CUSTOMER), nhân viên (STAFF), quản trị (ADMIN)
- Liên quan: `docs/adr/ADR-0002-transactional-outbox.md`, `shared/auth`, `apps/web`

## 1. Mục tiêu

1. Đăng ký bằng email + mật khẩu, xác thực email trước khi đăng nhập.
2. Đăng nhập an toàn, cấp access token ngắn hạn và refresh token xoay vòng.
3. Đăng xuất, đăng xuất mọi thiết bị, đổi mật khẩu, quên/đặt lại mật khẩu.
4. Phân quyền theo role/permission, tương thích `AuthenticationGuard` hiện có.
5. Chống brute force, account enumeration, token replay và CSRF.
6. Event `UserRegistered`, `PasswordResetRequested` đi qua outbox tới notification-service để gửi email.

Ngoài phạm vi giai đoạn này: OAuth Google/Facebook, MFA/TOTP, đăng nhập bằng số điện thoại, SSO nội bộ.

## 2. Hiện trạng và khoảng trống

Đã có:

- `shared/auth`: `AuthenticationChain` gồm JWT → kiểm tra token thu hồi → permission.
- `JwtClaims { sub, jti, permissions }`, `AuthenticationGuard` đọc `Authorization: Bearer`.
- Bảng `identity.revoked_tokens`, `JWT_SECRET`, guard đã dùng được cho Order.
- `apps/web` có trang `/login` rỗng, chưa có form hay session.

Còn thiếu:

- Không có bảng user, mật khẩu, session/refresh token, token xác thực email.
- Không có API đăng ký/đăng nhập/refresh/logout.
- Chưa cấu hình TTL, issuer, audience cho JWT.
- Chưa có rate limit, khóa tài khoản, audit bảo mật.
- Frontend chưa có form, route protection hay xử lý refresh.

## 3. Quyết định thiết kế

| Chủ đề                     | Quyết định                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| Ranh giới                  | Identity là bounded context riêng, schema `identity`; module khác chỉ dùng `modules/identity/index.ts` |
| Mật khẩu                   | Argon2id (m=19456 KiB, t=2, p=1); không bao giờ log/trả về hash                                        |
| Access token               | JWT 15 phút, claims `sub`, `jti`, `sid`, `permissions`, `iss`, `aud`                                   |
| Refresh token              | Chuỗi ngẫu nhiên 32 byte, chỉ lưu SHA-256 trong DB, xoay vòng mỗi lần refresh                          |
| Replay refresh             | Phát hiện token cũ bị dùng lại → thu hồi toàn bộ session family                                        |
| Lưu token phía web         | HttpOnly cookie do API đặt; access cookie ngắn hạn, refresh cookie giới hạn path                       |
| CSRF                       | SameSite=Lax + kiểm tra `Origin`; double-submit `X-CSRF-Token` cho mutation sau đăng nhập              |
| Token xác thực email/reset | Ngẫu nhiên 32 byte, lưu hash, dùng một lần, có hạn                                                     |
| Chống enumeration          | Register/forgot-password luôn trả thông báo trung tính, không tiết lộ email tồn tại                    |
| Brute force                | Rate limit theo IP + email; khóa tạm sau 5 lần sai liên tiếp                                           |
| Event                      | Ghi outbox `identity` cùng transaction; không publish trực tiếp trong request                          |

### 3.1. Vì sao không lưu token trong localStorage

localStorage bị XSS đọc được. HttpOnly cookie giảm rủi ro đánh cắp token; đổi lại phải xử lý CSRF. Với đồ án, API đặt cookie và guard đọc cookie là phương án ít tầng nhất. Nếu sau này cần SSR chặt hơn, chuyển sang BFF (Next.js Route Handler giữ token, browser chỉ giữ cookie phiên của web).

## 4. Mô hình dữ liệu

Tất cả bảng nằm trong schema `identity`, không foreign key sang schema khác.

### 4.1. `users`

| Cột                        | Kiểu                   | Ghi chú                                                      |
| -------------------------- | ---------------------- | ------------------------------------------------------------ |
| `id`                       | uuid PK                | sinh ở application                                           |
| `email`                    | text UNIQUE NOT NULL   | lưu lowercase đã trim                                        |
| `display_name`             | text NOT NULL          | 1–120 ký tự                                                  |
| `phone`                    | text NULL              | chuẩn hóa E.164 nếu có                                       |
| `role`                     | text NOT NULL          | `CUSTOMER` \| `STAFF` \| `ADMIN`, default `CUSTOMER`         |
| `status`                   | text NOT NULL          | `PENDING_VERIFICATION` \| `ACTIVE` \| `LOCKED` \| `DISABLED` |
| `email_verified_at`        | timestamptz NULL       |                                                              |
| `failed_login_count`       | int NOT NULL default 0 | reset khi đăng nhập thành công                               |
| `locked_until`             | timestamptz NULL       | khóa tạm                                                     |
| `created_at`, `updated_at` | timestamptz NOT NULL   |                                                              |

Index: `UNIQUE(email)`, `(status, created_at)`.

### 4.2. `credentials`

| Cột                    | Kiểu                                               | Ghi chú              |
| ---------------------- | -------------------------------------------------- | -------------------- |
| `user_id`              | uuid PK, FK `identity.users(id)` ON DELETE CASCADE |                      |
| `password_hash`        | text NOT NULL                                      | Argon2id PHC string  |
| `password_changed_at`  | timestamptz NOT NULL                               |                      |
| `must_change_password` | boolean NOT NULL default false                     | dùng cho admin reset |

### 4.3. `sessions`

Mỗi lần đăng nhập tạo một session; refresh token thuộc session.

| Cột                          | Kiểu                     | Ghi chú                                                       |
| ---------------------------- | ------------------------ | ------------------------------------------------------------- |
| `id`                         | uuid PK                  | claim `sid`                                                   |
| `user_id`                    | uuid FK users            |                                                               |
| `family_id`                  | uuid NOT NULL            | nhóm token xoay vòng                                          |
| `refresh_token_hash`         | char(64) UNIQUE NOT NULL | SHA-256 hex                                                   |
| `user_agent`                 | text NULL                |                                                               |
| `ip_address`                 | inet NULL                |                                                               |
| `created_at`, `last_used_at` | timestamptz NOT NULL     |                                                               |
| `expires_at`                 | timestamptz NOT NULL     | 14 ngày                                                       |
| `revoked_at`                 | timestamptz NULL         |                                                               |
| `revoked_reason`             | text NULL                | `LOGOUT` \| `ROTATED` \| `REUSE_DETECTED` \| `PASSWORD_RESET` |

Index: `(user_id, revoked_at)`, `UNIQUE(refresh_token_hash)`, `(family_id)`.

### 4.4. `verification_tokens`

| Cột           | Kiểu                            | Ghi chú                            |
| ------------- | ------------------------------- | ---------------------------------- |
| `id`          | uuid PK                         |                                    |
| `user_id`     | uuid FK users ON DELETE CASCADE |                                    |
| `purpose`     | text NOT NULL                   | `EMAIL_VERIFY` \| `PASSWORD_RESET` |
| `token_hash`  | char(64) UNIQUE NOT NULL        |                                    |
| `expires_at`  | timestamptz NOT NULL            | verify 24h, reset 30 phút          |
| `consumed_at` | timestamptz NULL                | dùng một lần                       |
| `created_at`  | timestamptz NOT NULL            |                                    |

Index: `(user_id, purpose, consumed_at)`.

### 4.5. `security_events`

Audit bất biến: `id bigserial`, `user_id NULL`, `event_type`, `ip_address`, `user_agent`, `metadata jsonb`, `created_at`. Ghi các sự kiện: `LOGIN_SUCCEEDED`, `LOGIN_FAILED`, `ACCOUNT_LOCKED`, `TOKEN_REUSE_DETECTED`, `PASSWORD_CHANGED`, `PASSWORD_RESET_COMPLETED`, `SESSION_REVOKED`.

### 4.6. Phân quyền

Giai đoạn đầu dùng map role → permission trong code:

```ts
CUSTOMER: ['orders:read', 'orders:write', 'profile:read', 'profile:write'];
STAFF: ['catalog:write', 'orders:read', 'shipping:write'];
ADMIN: ['*'];
```

Khi phát token, tính `permissions` từ role. Nếu sau này cần gán quyền động, thêm `role_permissions` mà không đổi `JwtClaims`.

## 5. API

Base: `/auth`. Mọi response lỗi theo dạng:

```json
{ "code": "INVALID_CREDENTIALS", "message": "...", "correlationId": "..." }
```

| Method | Path                        | Body                               | Thành công                               | Lỗi chính                                                                 |
| ------ | --------------------------- | ---------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------- |
| POST   | `/auth/register`            | `email`, `password`, `displayName` | 201 `{ userId, status }`                 | 400 `VALIDATION_ERROR`, 409 `EMAIL_TAKEN` (chỉ khi cần), 429              |
| POST   | `/auth/verify-email`        | `token`                            | 204                                      | 400 `TOKEN_INVALID_OR_EXPIRED`                                            |
| POST   | `/auth/resend-verification` | `email`                            | 202                                      | 429                                                                       |
| POST   | `/auth/login`               | `email`, `password`, `rememberMe?` | 200 `{ user, permissions }` + Set-Cookie | 401 `INVALID_CREDENTIALS`, 403 `EMAIL_NOT_VERIFIED`/`ACCOUNT_LOCKED`, 429 |
| POST   | `/auth/refresh`             | cookie refresh                     | 200 `{ user, permissions }` + cookie mới | 401 `SESSION_INVALID`                                                     |
| POST   | `/auth/logout`              | —                                  | 204                                      | 401                                                                       |
| POST   | `/auth/logout-all`          | —                                  | 204                                      | 401                                                                       |
| POST   | `/auth/forgot-password`     | `email`                            | 202 (luôn trung tính)                    | 429                                                                       |
| POST   | `/auth/reset-password`      | `token`, `newPassword`             | 204                                      | 400 `TOKEN_INVALID_OR_EXPIRED`, 422 `WEAK_PASSWORD`                       |
| POST   | `/auth/change-password`     | `currentPassword`, `newPassword`   | 204                                      | 401, 422                                                                  |
| GET    | `/auth/me`                  | —                                  | 200 profile + permissions                | 401                                                                       |
| GET    | `/auth/sessions`            | —                                  | 200 danh sách session                    | 401                                                                       |
| DELETE | `/auth/sessions/:id`        | —                                  | 204                                      | 401/404                                                                   |

Cookie đề xuất:

| Cookie         | HttpOnly | SameSite | Path            | TTL     |
| -------------- | -------- | -------- | --------------- | ------- |
| `ecom_access`  | có       | Lax      | `/`             | 15 phút |
| `ecom_refresh` | có       | Strict   | `/auth/refresh` | 14 ngày |
| `ecom_csrf`    | không    | Lax      | `/`             | 14 ngày |

Yêu cầu thêm: `Secure` khi production; CORS chỉ cho `WEB_ORIGIN` với `credentials: true`.

## 6. Luồng nghiệp vụ

### 6.1. Đăng ký + xác thực email

1. Chuẩn hóa email; kiểm tra định dạng và password policy.
2. Nếu email đã tồn tại: trả 201/202 trung tính và có thể gửi email nhắc đăng nhập (không xác nhận tồn tại).
3. Tạo `users` (PENDING_VERIFICATION), `credentials`, token verify hash trong một transaction.
4. Ghi outbox `UserRegistered` chứa `userId`, `email`, `displayName`, `verificationToken` (raw, TTL 24h).
5. Notification-service gửi email link `WEB_ORIGIN/verify-email?token=...`.
6. `verify-email`: tra token theo hash, chưa dùng, chưa hết hạn → set `ACTIVE`, `email_verified_at`, `consumed_at`; ghi event `EmailVerified`.

Cho phép đăng nhập khi chưa verify? Không. Trả 403 `EMAIL_NOT_VERIFIED`; FE hiện nút gửi lại email.

### 6.2. Đăng nhập

1. Rate limit theo IP + email trước khi kiểm tra mật khẩu.
2. Tìm user theo email; nếu không có vẫn chạy một phép verify Argon2 giả để cân bằng thời gian.
3. Kiểm tra `status`, `locked_until`, verify mật khẩu.
4. Sai: tăng `failed_login_count`; đủ 5 lần → `locked_until = now + 15 phút`, ghi audit, trả 401/423.
5. Đúng: reset counter; tạo session + refresh token; phát access JWT; đặt cookie; ghi audit.
6. Trả profile + permissions, không trả token trong body.

### 6.3. Refresh xoay vòng

1. Băm refresh cookie, tìm session còn hiệu lực.
2. Không thấy nhưng hash từng thuộc family đã revoke → nghi reuse: thu hồi cả family, ghi audit, 401.
3. Hợp lệ: tạo refresh mới, cập nhật hash + `last_used_at`, phát access mới. Token cũ không dùng lại được.
4. Refresh hết hạn/tài khoản bị khóa → 401 và xóa cookie.

### 6.4. Đăng xuất

- Logout: revoke session hiện tại, thêm `jti` access vào `revoked_tokens` tới khi hết hạn, xóa cookie.
- Logout-all: revoke mọi session của user; access token cũ vẫn hợp lệ tối đa 15 phút (chấp nhận) hoặc thêm `sid` vào danh sách thu hồi nếu cần.

### 6.5. Quên/đặt lại mật khẩu

1. Forgot: luôn 202. Nếu user tồn tại và ACTIVE, tạo token reset hash TTL 30 phút, ghi outbox `PasswordResetRequested`.
2. Reset: kiểm tra token, password policy, cập nhật hash, `password_changed_at`, đánh dấu token đã dùng, revoke toàn bộ session, ghi audit + event `PasswordChanged`.

### 6.6. Đổi mật khẩu khi đang đăng nhập

Kiểm tra mật khẩu hiện tại, cập nhật hash, revoke các session khác (giữ session hiện tại), ghi audit. Nếu `must_change_password` thì xóa cờ.

## 7. Bảo mật

- Password policy: tối thiểu 10 ký tự, tối đa 128, cấm trùng email/displayName, kiểm tra danh sách phổ biến; không bắt buộc ký tự đặc biệt.
- Argon2id tham số ở trên; rehash khi đổi tham số.
- Không trả `password_hash`, token, IP thô cho client.
- JWT: đặt `issuer`, `audience`, thuật toán HS256 với secret ≥ 32 byte; kiểm tra `typ=access`.
- Rate limit: 5 login/phút/IP, 5 register/giờ/IP, 3 forgot/giờ/email; dùng Redis để đúng khi scale ngang.
- Cookie: HttpOnly, Secure, SameSite, `__Host-` prefix nếu không cần subdomain.
- CSRF: kiểm tra `Origin`/`Referer`; mutation cần `X-CSRF-Token` khớp cookie `ecom_csrf`.
- CORS: allowlist `WEB_ORIGIN`, credentials.
- Log: chỉ log `userId`, `sessionId`, `eventType`; không log mật khẩu/token.
- Email link dùng token một lần; không đưa token vào query log của analytics.
- Session fixation: luôn tạo session mới sau login; rotate refresh.
- Timing: dùng verify giả khi email không tồn tại.

## 8. Cấu trúc module

```text
modules/identity/
  domain/
    user.aggregate.ts
    email.vo.ts
    password-policy.ts
    session.ts
    identity.errors.ts
  application/
    commands/register-user.handler.ts
    commands/verify-email.handler.ts
    commands/login.handler.ts
    commands/refresh-session.handler.ts
    commands/logout.handler.ts
    commands/forgot-password.handler.ts
    commands/reset-password.handler.ts
    commands/change-password.handler.ts
    queries/get-profile.handler.ts
    ports/user.repository.ts
    ports/session.repository.ts
    ports/password-hasher.ts
    ports/access-token-issuer.ts
    ports/secure-token-generator.ts
    ports/identity-event-outbox.ts
    ports/clock.ts
  infrastructure/
    argon-password-hasher.ts
    jwt-access-token-issuer.ts
    secure-token-generator.ts
    identity.repository.ts
    identity-unit-of-work.ts
    identity-event-outbox.ts
    migrations/003_create_identity_tables.ts
  presentation/
    auth.controller.ts
    auth.dto.ts
    auth-cookies.ts
  identity.tokens.ts
  identity.module.ts
  index.ts
```

Chỉ `index.ts` được export port/type dùng chéo module. `AuthenticationGuard` được mở rộng để đọc token từ cookie nhưng vẫn giữ Bearer cho tích hợp cũ.

## 9. Frontend

Trang cần có:

- `/register`: email, tên hiển thị, mật khẩu, xác nhận; hiển thị lỗi theo trường.
- `/verify-email`: đọc token, gọi API, hiển thị thành công/thất bại và nút gửi lại.
- `/login`: email, mật khẩu, ghi nhớ; xử lý 403 chưa xác thực, 423 bị khóa, 429.
- `/forgot-password`, `/reset-password`.
- `/account`: profile, đổi mật khẩu, danh sách phiên, đăng xuất mọi thiết bị.
- `middleware.ts`: chỉ kiểm tra sự tồn tại cookie cho route bảo vệ; quyền thật do API quyết định.
- Client fetch dùng `credentials: 'include'`; gặp 401 thì gọi `/auth/refresh` một lần rồi thử lại; refresh thất bại → về `/login`.

Không lưu token trong localStorage/sessionStorage. Không render dữ liệu nhạy cảm từ JWT ở client; gọi `/auth/me`.

## 10. Event và thông báo

Bổ sung contract trong `shared/events/contracts.ts`:

- `UserRegistered { userId, email, displayName, verificationToken, expiresAt }`
- `EmailVerified { userId, email }`
- `PasswordResetRequested { userId, email, resetToken, expiresAt }`
- `PasswordChanged { userId, email }`
- `AccountLocked { userId, email, lockedUntil }`

Notification-service định tuyến theo `eventType` để gửi email tương ứng (SMTP hoặc MailHog ở local). Không log raw token; nếu cần an toàn hơn, notification-service gọi lại API nội bộ để lấy link thay vì nhận token trong event.

## 11. Kiểm thử

### Unit

- Password policy, email chuẩn hóa, aggregate chuyển trạng thái.
- Register/Login: email trùng, sai mật khẩu, chưa verify, bị khóa, thành công.
- Refresh: xoay token, reuse detection thu hồi family.
- Reset password: token hết hạn/đã dùng, đổi thành công revoke session.
- Guard: token thiếu/sai/hết hạn/bị thu hồi/thiếu permission.

### Integration (Testcontainers PostgreSQL + Redis)

- Migration chạy sạch, unique email, cascade credentials.
- Register → outbox `UserRegistered` đúng một event.
- Login → session + cookie; refresh xoay vòng; token cũ bị từ chối.
- Reset password → mọi session cũ bị revoke.
- Rate limit/lock sau 5 lần sai.

### E2E

`register → nhận token (test hook/DB) → verify → login → me → refresh → logout → refresh bị từ chối`.

### Tiêu chí hoàn thành

1. Không có mật khẩu/token trong log và response.
2. Đăng nhập sai 5 lần bị khóa 15 phút.
3. Refresh token cũ dùng lại bị 401 và thu hồi family.
4. Email chưa verify không đăng nhập được.
5. Reset mật khẩu thu hồi toàn bộ session.
6. Guard cũ của Order vẫn hoạt động với Bearer token; cookie hoạt động với web.
7. `pnpm lint`, `pnpm test`, `pnpm test:integration`, `pnpm check:boundaries`, `pnpm build` đều pass.

## 12. Kế hoạch triển khai

| Bước | Nội dung                                                              | Kết quả                      |
| ---- | --------------------------------------------------------------------- | ---------------------------- |
| 1    | Migration identity, domain user/credential, password hasher, register | Tạo được user + outbox event |
| 2    | Verify email, login, JWT issuer, cookie, `/auth/me`                   | Đăng nhập end-to-end         |
| 3    | Session/refresh rotation, logout, revoke                              | Phiên an toàn, thu hồi được  |
| 4    | Forgot/reset/change password, audit, rate limit/lock                  | Luồng tài khoản đầy đủ       |
| 5    | Guard đọc cookie, CORS/CSRF, frontend pages                           | Web dùng được                |
| 6    | Notification templates + e2e + docs                                   | Bản hoàn chỉnh               |

Ước lượng: 8–12 ngày làm việc cho một người, chưa gồm OAuth/MFA.

## 13. Quyết định cần chốt

1. Email provider local/production: MailHog + SMTP hay dịch vụ ngoài?
2. Có cho đăng nhập bằng username/số điện thoại không?
3. Có cần MFA cho ADMIN ngay giai đoạn này không?
4. Dùng httpOnly cookie (đề xuất) hay BFF của Next.js?
5. Có cần đa ngôn ngữ cho email/password policy không?
