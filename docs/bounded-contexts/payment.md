# Bounded Context Canvas: Payment

## Mục đích

Khởi tạo và theo dõi giao dịch thanh toán cho đơn hàng; xác thực callback VNPay; phát kết quả thanh toán qua event.

## Ngôn ngữ chung

- **Payment**: một lần yêu cầu thu tiền cho một Order.
- **Refund**: một yêu cầu hoàn tiền gắn với Payment đã thu thành công.
- **Gateway transaction ID**: mã giao dịch do cổng thanh toán cấp; duy nhất trong Payment để chống IPN lặp.
- **IPN**: callback server-to-server của VNPay, chỉ được áp dụng sau khi kiểm tra chữ ký.

## Aggregate và bất biến

- `Payment` là aggregate root; tham chiếu Order bằng ID, không có khóa ngoại chéo schema.
- Mỗi payment có số tiền không âm, tiền tệ ISO và phương thức đã chọn.
- Payment chỉ chuyển từ `PENDING` sang `SUCCEEDED` hoặc `FAILED` một lần; callback lặp không phát event lần nữa.
- Một gateway transaction ID chỉ gắn với tối đa một Payment.
- Chỉ Payment `SUCCEEDED` mới có thể hoàn tiền; tổng hoàn không vượt số tiền đã thu.
- COD không tạo giao dịch cổng thanh toán; ghi nhận phương thức và chờ xác nhận thu hộ từ luồng giao hàng.

## Giao tiếp

- **Nghe**: `OrderCreated` để khởi tạo payment; `OrderCancelled` để hoàn tiền nếu đã thu.
- **Phát**: `PaymentSucceeded`, `PaymentFailed`, `PaymentRefunded`.
- Event được ghi vào `payment.outbox` trong cùng transaction với dữ liệu Payment.
- Event dùng envelope `DomainEvent` hiện có và giữ nguyên hợp đồng đã thống nhất của nhóm.

## Tích hợp Order qua event

- Queue `payment.order-events` nhận `OrderCreated` và `OrderCancelled`; trạng thái xử lý lưu trong `payment.processed_events`.
- `OrderCreated`: tạo payment một lần cho mỗi `orderId` (COD không gọi cổng; VNPay/MoMo đi qua Strategy tương ứng).
- `OrderCancelled`: hoàn tiền phần còn lại của payment VNPay đã thu; payment COD hoặc chưa thu bị bỏ qua.
- Chiều ngược lại, queue `order.payment-events` nhận `PaymentSucceeded` để chuyển đơn `PENDING → CONFIRMED`, và `PaymentFailed` để chuyển `PENDING → CANCELLED` đồng thời giải phóng tồn kho.
- Hạn chế hiện tại: luồng tạo payment chạy bất đồng bộ nên `redirectUrl` của VNPay/MoMo chưa được trả về client; cần bổ sung phiên thanh toán đồng bộ hoặc endpoint tra cứu ở bước checkout.

## Tích hợp ngoài

- `VnpayAdapter` chuyển query/IPN theo định dạng VNPay sang kiểu nội bộ; chữ ký được kiểm tra trước khi dữ liệu vào domain.
- `CodStrategy`, `VnpayStrategy`, `MockMomoStrategy` thực hiện lựa chọn phương thức.
- `GatewayFactory` cung cấp processor, refund processor và signature verifier cùng một gateway.

## Ranh giới dữ liệu

- Schema riêng `payment`: `payments`, `refunds`, `outbox`, `processed_events`.
- Bí mật VNPay lấy từ biến môi trường; không lưu dữ liệu thẻ.
- `orderId` và `userId` chỉ là tham chiếu dạng ID, không có foreign key sang schema Order/Identity.

## Chất lượng cần chứng minh

- IPN đúng chữ ký lặp ba lần chỉ áp dụng trạng thái một lần.
- IPN sai chữ ký bị từ chối.
- Lỗi gateway kích hoạt circuit breaker theo các trạng thái đóng, mở, nửa mở.
- Broker gián đoạn không làm mất event nhờ outbox.

## Thử VNPay Sandbox cục bộ

1. Điền `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` do VNPay cấp cho môi trường sandbox vào `.env`.
2. Chạy `docker compose up --build`; API chỉ cần các thông tin sandbox này khi tạo hoặc xác thực giao dịch.
3. Trong môi trường local, gọi `POST /payments/vnpay/sandbox` với `orderId`, `userId`, `amount` và `currency: "VND"`; dùng `redirectUrl` trong response để mở trang thanh toán sandbox.
4. VNPay quay về `/payments/vnpay/return` để hiển thị kết quả đã ký; trạng thái nghiệp vụ chỉ được cập nhật từ IPN tại `/payments/vnpay/ipn`.

Endpoint tạo giao dịch thử chỉ hoạt động khi `PAYMENT_SANDBOX_TESTING_ENABLED=true` và không nhận yêu cầu trong production nếu không bật rõ ràng.
