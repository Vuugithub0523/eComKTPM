# Current-policy note

The tier numbering and exact member discounts, voucher quotas/values, and freeship thresholds in older sections below predate the latest owner-provided rules. Use [ADR-0006](adr/ADR-0006-pricing-rules-and-shipping-handoff.md) for current policy. The owner confirmed that `3004`–`3007` are assignment/interface labels within the monolith, not TCP listeners.

# Architecture Decision Records (ADR) — Hệ thống E-Commerce Thời Trang

Tài liệu này ghi nhận các quyết định kiến trúc, quy tắc nghiệp vụ cốt lõi, cấu hình cổng dịch vụ (Ports) và phạm vi dữ liệu chuẩn cho hệ thống thương mại điện tử thời trang hướng sự kiện (Event-Driven Architecture).

---

## ADR-001: Phân tách Dịch vụ và Quy hoạch Cổng kết nối (Service Ports)

### Bối cảnh

Hệ thống cần tách biệt rõ ràng các Bounded Contexts để đảm bảo khả năng mở rộng độc lập, đồng thời bổ sung dịch vụ chuyên trách quản lý hạng thành viên và đặc quyền khách hàng thân thiết.

### Quyết định

Phê duyệt và chuẩn hóa danh sách các cổng dịch vụ nội bộ (Internal Ports) như sau:

| Service / Port Name |  Port  | Trách nhiệm chính                                                                                                     |
| :------------------ | :----: | :-------------------------------------------------------------------------------------------------------------------- |
| **CatalogPort**     | `3004` | Quản lý thông tin sản phẩm (`productId`), biến thể màu/size (`variantId`), danh mục và giá niêm yết gốc.              |
| **PricingPort**     | `3005` | Tính toán giá cuối cùng, kiểm tra điều kiện áp dụng voucher, tính phí vận chuyển và ngưỡng freeship.                  |
| **InventoryPort**   | `3006` | Quản lý tồn kho thực tế theo `variantId`, giữ chỗ tạm thời (reservation) khi tạo đơn và hoàn kho khi hủy đơn.         |
| **MemberTierPort**  | `3007` | _(Bổ sung)_ Quản lý hồ sơ hạng thành viên, tính điểm tích lũy sau khi giao hàng thành công và kích hoạt nâng/hạ hạng. |

### Hệ quả

- Các dịch vụ giao tiếp bất đồng bộ qua Event Bus đối với các luồng thay đổi trạng thái (`OrderCreated`, `OrderDelivered`, `MemberTierChanged`) và gọi đồng bộ qua các Port tương ứng khi cần truy vấn dữ liệu tức thời ở bước Checkout.

---

## ADR-002: Hệ thống Hạng Thành Viên (Member Tiers)

### Bối cảnh

Cần có cơ chế phân loại khách hàng rõ ràng để áp dụng chính sách ưu đãi, voucher và đặc quyền theo mức độ gắn bó.

### Quyết định

Thiết lập **4 cấp bậc thành viên** được định danh bằng mã số từ `3` đến `0` (số càng nhỏ, thứ hạng càng cao):

| Mã hạng (`tierCode`) | Tên hạng (`tierName`) |    Cấp độ ưu tiên    | Đặc quyền chung                                                          |
| :------------------: | :-------------------- | :------------------: | :----------------------------------------------------------------------- |
|       **`3`**        | **Đồng**              | Thấp nhất (Mặc định) | Cấp khi đăng ký tài khoản mới (`UserRegistered`).                        |
|       **`2`**        | **Bạc**               |      Trung bình      | Nhận nhiều voucher hơn và giá trị giảm cao hơn hạng Đồng.                |
|       **`1`**        | **Vàng**              |         Cao          | Nhận gói voucher định kỳ giá trị cao và ưu tiên ngưỡng freeship tốt hơn. |
|       **`0`**        | **Bạch Kim**          |       Cao nhất       | Số lượng voucher tối đa và giá trị ưu đãi cao nhất toàn hệ thống.        |

### Hệ quả

- `MemberTierPort (3007)` chịu trách nhiệm phát sự kiện `MemberTierChanged` kèm `userId`, `oldTier`, `newTier` mỗi khi khách hàng đạt ngưỡng thăng hạng.
- `PricingPort (3005)` lắng nghe sự kiện này để tự động phát hành gói voucher tương ứng với hạng mới.

---

## ADR-003: Chính sách Voucher & Ngưỡng Freeship

### Bối cảnh

Cần cân bằng giữa việc kích cầu mua sắm theo giá trị đơn hàng, tối ưu chi phí vận chuyển theo khoảng cách và kiểm soát việc cộng dồn khuyến mãi.

### Quyết định

1. **Phân loại Voucher:** Hệ thống chia voucher thành **2 hạng mục** độc lập:
   - `SHIPPING`: Voucher giảm trực tiếp vào phí vận chuyển.
   - `ORDER_DISCOUNT`: Voucher giảm trực tiếp vào tổng tiền hàng của đơn hàng.
2. **Quy tắc áp dụng trên một đơn hàng:**
   - Mỗi đơn hàng được áp dụng **tối đa 02 voucher**, bắt buộc thuộc **02 hạng mục khác nhau** (tối đa 01 `SHIPPING` + 01 `ORDER_DISCOUNT`).
   - Không cho phép áp dụng đồng thời 2 voucher cùng một hạng mục trên cùng một đơn.
3. **Phân bổ Voucher theo hạng thành viên:**
   - Thành viên ở bậc càng cao (`0: Bạch Kim` > `1: Vàng` > `2: Bạc` > `3: Đồng`) sẽ được cấp **số lượng voucher nhiều hơn** và **mệnh giá / tỷ lệ giảm giá cao hơn**.
4. **Tính ngưỡng miễn phí vận chuyển (Freeship):**
   - Phí ship và ngưỡng đạt freeship được `PricingPort (3005)` tính toán động dựa trên **2 tham số đầu vào bắt buộc**:
     - **Khoảng cách địa lý:** Khoảng cách từ kho xuất hàng đến địa chỉ nhận hàng của khách.
     - **Giá trị đơn hàng:** Tổng giá trị hàng hóa sau khi áp dụng giảm giá sản phẩm.

### Hệ quả

- Khi đơn hàng được tạo (`OrderCreated`), các voucher đã chọn sẽ bị khóa tạm thời (`LOCKED`) tại `PricingPort` để tránh gian lận dùng chung cho nhiều đơn, và chỉ được mở khóa (`RELEASED`) nếu phát sinh sự kiện `OrderCancelled`.

---

## ADR-004: Thời hạn Thanh toán Trực tuyến (Online Payment Timeout)

### Bối cảnh

Các đơn hàng thanh toán online nhưng khách hàng bỏ ngang không thanh toán sẽ gây chiếm dụng tồn kho ảo (overselling/stock locking) và khóa voucher của người dùng.

### Quyết định

- Thời gian chờ thanh toán tối đa cho mọi phương thức thanh toán trực tuyến (Online) là **15 phút** kể từ thời điểm đơn hàng được khởi tạo (`OrderCreated`).
- Sau **15 phút**, nếu `Payment` chưa ghi nhận `PaymentSucceeded`, hệ thống tự động chuyển trạng thái đơn sang hủy và phát sự kiện `OrderCancelled` với mã lý do `PAYMENT_TIMEOUT`.

### Hệ quả

- `InventoryPort (3006)` bắt buộc giữ chỗ tồn kho (`reservedQuantity`) ngay khi nhận `OrderCreated` và giải phóng số lượng này khi nhận `OrderCancelled (PAYMENT_TIMEOUT)`.
- Hóa đơn (`InvoiceGenerated`) chỉ được phát hành sau khi đơn hàng được xác nhận hợp lệ (`OrderConfirmed`).

---

## ADR-005: Phạm vi và Cấu trúc Danh mục Sản phẩm (Product Catalog Scope)

### Bối cảnh

Cần chuẩn hóa cây danh mục và quy mô dữ liệu sản phẩm để phục vụ thiết kế cơ sở dữ liệu `CatalogPort (3004)`, đồng bộ tìm kiếm (`Search`) và khởi tạo dữ liệu mẫu (seeding/benchmarking).

### Quyết định

Hệ thống quản lý tổng cộng **2.000 sản phẩm** (chưa bao gồm các biến thể màu sắc/kích cỡ `variantId`), được phân chia thành **4 nhóm ngành hàng lớn** và **22 danh mục con**:

#### 1. Thời trang nam — 800 sản phẩm (40%)

- Áo thun: `150`
- Áo sơ mi: `150`
- Áo polo: `100`
- Áo khoác: `100`
- Quần jean: `100`
- Quần kaki / quần tây: `100`
- Quần short: `100`

#### 2. Thời trang nữ — 800 sản phẩm (40%)

- Váy / đầm: `180`
- Áo thun nữ: `120`
- Áo sơ mi / áo kiểu: `120`
- Chân váy: `100`
- Quần jean: `100`
- Quần dài: `100`
- Áo khoác: `80`

#### 3. Phụ kiện thời trang — 250 sản phẩm (12.5%)

- Túi xách: `80`
- Nón / mũ: `50`
- Balo: `40`
- Ví: `40`
- Thắt lưng: `40`

#### 4. Giày dép — 150 sản phẩm (7.5%)

- Giày sneaker: `70`
- Giày sandal / dép: `40`
- Giày da / giày công sở: `40`

### Hệ quả

- Mỗi sản phẩm trong 2.000 sản phẩm trên khi khởi tạo tại `CatalogPort` sẽ phát sinh sự kiện `ProductCreated` chứa danh sách các biến thể (`variantId` theo màu và size) để `InventoryPort` khởi tạo mức tồn kho ban đầu.
