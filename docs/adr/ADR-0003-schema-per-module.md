# ADR-0003: Mỗi module một schema PostgreSQL, không khóa ngoại chéo schema

- Trạng thái: Đã chấp nhận
- Ngày: 2026-11-30

## Bối cảnh

Modular monolith vẫn dùng chung một PostgreSQL. Nếu các module đọc/ghi bảng của nhau hoặc đặt khóa ngoại chéo, ranh giới module sẽ bị phá vỡ và việc tách service sau này gặp khó khăn. Cần một cơ chế migration hỗ trợ nhiều schema và kiểm tra tự động.

## Quyết định

Dùng Knex làm công cụ migration, chạy `knex.migrate.latest` riêng cho từng schema với bảng `knex_migrations` riêng. Mười module sở hữu mười schema: `identity`, `catalog`, `inventory`, `search`, `cart`, `pricing`, `order`, `payment`, `shipping`, `loyalty`. Mỗi module có thư mục migration riêng. Không khai báo foreign key sang schema khác; liên kết qua port, bản sao dữ liệu hoặc event. Script `check-cross-schema-fks` quét migration để chặn `.references()`, `.inTable()` và câu `REFERENCES` chéo schema.

## Hệ quả

Mỗi module có thể tiến hóa schema độc lập và có thể tách database sau này. Đổi lại, tính toàn vẹn tham chiếu giữa module phải được xử lý ở application/event, không dựa vào database. Migration của từng module phải chạy theo thứ tự schema đã đăng ký trong `runModuleMigrations`.
