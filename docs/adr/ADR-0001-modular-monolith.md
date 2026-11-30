# ADR-0001: Chọn Modular Monolith cho nền tảng ban đầu

- Trạng thái: Đã chấp nhận
- Ngày: 2026-11-30

## Bối cảnh

Đồ án có nhiều bounded context và nhóm bốn người, nhưng ở Mốc 0 cần triển khai nhanh, có thể chạy bằng một Compose stack và vẫn kiểm soát ranh giới để các nhóm làm việc độc lập. Tách toàn bộ module thành microservice ngay sẽ làm tăng chi phí triển khai, vận hành và kiểm thử tích hợp.

## Quyết định

Dùng NestJS modular monolith cho API; mỗi module sở hữu schema, migration, lớp domain/application/infrastructure/presentation và chỉ công khai port/event qua `index.ts`. Knex chạy migration độc lập theo schema. Giao tiếp nội bộ đồng bộ qua CQRS/port; tích hợp bất đồng bộ qua RabbitMQ, publisher confirm, transactional outbox và consumer idempotent. Notification service giữ riêng như consumer RabbitMQ.

## Hệ quả

Nhóm có thể phát triển và kiểm thử trong một tiến trình nhưng vẫn áp dụng ranh giới module có kiểm tra tự động. Outbox và consumer idempotent giảm rủi ro mất/nhân đôi event; cần giữ các thay đổi database và event contract tương thích khi nhiều module cùng phát triển. Việc tách service nghiệp vụ được hoãn đến khi có nhu cầu vận hành rõ ràng.
