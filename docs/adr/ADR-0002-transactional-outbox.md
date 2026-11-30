# ADR-0002: Giao event qua transactional outbox và consumer idempotent

- Trạng thái: Đã chấp nhận
- Ngày: 2026-11-30

## Bối cảnh

Module ghi dữ liệu nghiệp vụ và phát domain event cần nhất quán. Nếu publish RabbitMQ ngay trong request, một trong hai việc có thể thành công còn việc kia thất bại: mất event khi broker lỗi hoặc ghi event cho giao dịch đã rollback. RabbitMQ cũng chỉ bảo đảm at-least-once, nên consumer có thể nhận trùng.

## Quyết định

Mỗi module ghi event vào bảng `outbox` trong schema của mình bằng cùng transaction với dữ liệu nghiệp vụ. `OutboxRelay` claim batch có khóa lease, publish bằng publisher confirm, đánh dấu `published_at` khi thành công và lùi lịch thử lại với exponential backoff khi lỗi. Consumer kế thừa `IdempotentConsumer`; việc ghi `processed_events` và xử lý nghiệp vụ nằm trong cùng transaction, sau đó mới `ack`. Message lỗi tạm thời được `nack` và requeue, message sai định dạng bị loại bỏ.

## Hệ quả

Event không bị mất khi RabbitMQ gián đoạn và consumer chỉ xử lý một lần cho mỗi `eventId`. Hệ thống chấp nhận khả năng phát lại event (at-least-once), nên handler nghiệp vụ vẫn phải có tính idempotent ở mức nghiệp vụ. Bảng outbox và `processed_events` phải được dọn hoặc lưu trữ định kỳ khi dữ liệu lớn.
