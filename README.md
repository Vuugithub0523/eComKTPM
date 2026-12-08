# eCom KTPM — Mốc 0

Khung monorepo cho đồ án thương mại điện tử: NestJS modular monolith, CQRS, event-driven, PostgreSQL theo schema, Redis, RabbitMQ, Elasticsearch và Next.js. Order/Inventory có lát cắt checkout (tính giá qua port, giữ kho, lưu snapshot/outbox và hủy đơn); Payment có luồng VNPay sandbox/IPN, COD và MoMo mock, ghi event thanh toán qua outbox; Notification service tiêu thụ event từ RabbitMQ. Các module nghiệp vụ còn lại vẫn đang được phát triển.

## Yêu cầu

- Node.js 22 trở lên
- pnpm 10.15.1 (bật bằng `corepack enable` nếu máy chưa có pnpm)
- Docker Engine và Docker Compose v2
- Ít nhất 4 GB RAM trống; Elasticsearch được cấu hình heap 1 GB mặc định

## Cài đặt trên máy mới

```sh
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env
# Thay các giá trị change-me/replace-me trong .env trước khi dùng ngoài máy local.
docker compose up --build --wait
```

`corepack enable` chỉ cần chạy một lần để bật pnpm đúng phiên bản trong `packageManager`. Trên Windows, dùng `Copy-Item .env.example .env` thay cho `cp` nếu shell không hỗ trợ lệnh Unix.

- Web: <http://localhost:3000>
- API health: <http://localhost:3001/health>
- RabbitMQ management: <http://localhost:15672>
- Elasticsearch: <http://localhost:9200>

API chạy migration khi container khởi động. Migration tạo schema riêng cho mười module, các bảng `outbox`/`processed_events`, và bảng thu hồi token trong schema `identity`. Dữ liệu PostgreSQL, Redis, RabbitMQ và Elasticsearch được giữ trong Docker volumes; `docker compose down --volumes` xóa dữ liệu local.

## Kiểm tra

```sh
pnpm format:check
pnpm lint
pnpm test
pnpm --filter @ecom/api test:e2e
pnpm check:boundaries
pnpm test:integration
pnpm build
```

`pnpm test` chạy unit tests không cần Docker. `pnpm test:integration` dùng Testcontainers để khởi động PostgreSQL/RabbitMQ; Docker daemon phải hoạt động. `pnpm check:boundaries` kiểm tra import giữa module, cấm khóa ngoại chéo schema, và xác nhận các fixture vi phạm ranh giới module/testing bị từ chối.

`pnpm --filter @ecom/api test:e2e` chạy checkout thử với các port giả trong `modules/<module>/testing/`, không cần Docker hoặc adapter thật của module khác. Chỉ file test được phép import từ thư mục `testing/`.

## Thanh toán

Payment hỗ trợ COD, MoMo mock và VNPay sandbox. Điền `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` và các biến `VNPAY_*` trong `.env` (xem `.env.example`) để bật tạo giao dịch và nhận IPN. Luồng thử nghiệm, quy tắc chữ ký và mô hình dữ liệu nằm trong `docs/bounded-contexts/payment.md`.

## Bắt đầu một module

Mỗi module ở `apps/api/src/modules/<module>/` có `domain/`, `application/`, `infrastructure/`, `presentation/`, migration riêng và `index.ts` làm API công khai. Đưa port và event type cần chia sẻ vào `index.ts`; import module khác qua public API, không qua đường dẫn nội bộ. Tạo migration trong schema của module và không khai báo khóa ngoại sang schema khác. Shared kernel nằm trong `apps/api/src/shared/`.

Các port ban đầu là type-only generic để chủ module tự khai báo request/response, không áp đặt nghiệp vụ. Các event contracts trong `shared/events` chỉ khai báo envelope/type.

## Thành phần

- `apps/api`: NestJS, `@nestjs/cqrs`, CQRS buses, auth scaffold, outbox relay và idempotent consumer.
- `apps/notification-service`: consumer RabbitMQ độc lập, chỉ ghi nhận event vào structured log ở Mốc 0.
- `apps/web`: Next.js + Tailwind, trang khung và health check API.

## Quyết định kiến trúc

Các ADR nằm trong `docs/adr/`: mẫu quyết định, Modular Monolith, transactional outbox/consumer idempotent, schema riêng cho từng module và cưỡng chế ranh giới bằng dependency-cruiser. Khi thay đổi một quyết định đáng kể, thêm ADR mới thay vì sửa lịch sử ADR cũ.

Kế hoạch thiết kế đăng ký/đăng nhập đầy đủ nằm trong `docs/design/auth-identity.md`.
