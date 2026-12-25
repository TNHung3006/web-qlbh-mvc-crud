# Tài Liệu Thiết Kế Hệ Thống — Shop Giải Khát v2 (Revamp Toàn Diện)

**Ngày:** 2026-12-25  
**Trạng thái:** Chờ phê duyệt (đi kèm Kế hoạch Triển khai `docs/plans/2026-12-25-shop-giai-khat-revamp-plan.md`)  
**Phạm vi:** Đại tu toàn bộ hệ thống Quản Lý Bán Hàng (Shop Giải Khát) từ ASP.NET Core MVC legacy sang kiến trúc hiện đại tách Backend ASP.NET Core 8 Web API + Frontend Next.js App Router.

---

## 1. Mục tiêu & Lý do nâng cấp (Intent & Why)

Dự án cũ (`Hung_Tran_Ngoc_66131218_Web_QLBH`) được viết theo kiểu CRUD học thuật trên ASP.NET Core MVC, tồn tại nhiều vấn đề cốt lõi về bảo mật (mật khẩu plaintext, 18+ controller quản trị không xác thực, IDOR, GET đặt hàng/đổi giỏ, path traversal khi xóa ảnh), lỗi nghiệp vụ (`CTMH_Insert` ghi nhầm vào `CTBH`, không có quản lý tồn kho, biểu đồ doanh thu và nhãn khuyến mãi hardcode giả), kiến trúc khó bảo trì (`ApplicationDbContext` 1.127 dòng, truy vấn N+1, sinh ID bằng vòng `WHILE`) và giao diện chưa thân thiện với khách hàng lẫn nhân viên vận hành.

Phiên bản **Shop Giải Khát v2** nhằm đạt mục tiêu kép:
1. **Chuẩn kiến trúc chuyên nghiệp cho Portfolio/Đồ án:** Mã nguồn sạch, phân tầng rõ ràng, bảo mật đạt chuẩn production, có test tự động (unit + integration), tài liệu đầy đủ.
2. **Đủ thực tế để vận hành bán lẻ đồ uống thật:** Trải nghiệm mua hàng online mượt mà (tìm/lọc/Cart Drawer/Checkout COD-VietQR-VNPay), màn hình POS bán tại quầy kèm in hóa đơn PDF, tồn kho tự động chính xác tuyệt đối, khuyến mãi/voucher thật và báo cáo doanh thu–lợi nhuận thật.

---

## 2. Mục tiêu, Ngoài phạm vi & Anti-Goals

### Mục tiêu (Goals)
- **Storefront (Khách hàng):** Vào thẳng trang cửa hàng Shop Giải Khát tại `/`; tìm kiếm tức thì, lọc đa điều kiện (Nhóm, Loại, Hãng, Khoảng giá, Sắp xếp, Phân trang); Cart Drawer thêm/sửa/xóa không reload trang; quy trình Checkout đầy đủ (chọn địa chỉ Tỉnh/Xã, ghi chú, áp mã Voucher, chọn COD / VietQR động / VNPay Sandbox); theo dõi trạng thái đơn hàng thực tế và hủy đơn khi còn ở trạng thái chờ.
- **Admin Workspace & POS (Nhân viên):**
  - **POS bán tại quầy:** Giao diện tối ưu tốc độ (tìm/chọn sản phẩm theo nhóm, giỏ POS, áp voucher, tính tiền thừa, thanh toán Tiền mặt/VietQR, in hóa đơn PDF).
  - **Quản lý đơn hàng hợp nhất:** Xem và tạo Đơn bán / Đơn nhập kèm toàn bộ dòng sản phẩm trên **cùng một màn hình** (chấm dứt việc tách rời `DonBanHangs` và `CTBHs`).
  - **Tồn kho tự động & Nhật ký kho:** Nhập hàng (`Received`) tự cộng kho và cập nhật giá vốn bình quân; Bán Online/POS tự trừ kho an toàn đồng thời; Hủy đơn tự hoàn kho; Cảnh báo sản phẩm sắp hết hàng (`StockQuantity <= LowStockThreshold`); Ghi log `InventoryTransactions` cho mọi biến động.
  - **Khuyến mãi & Voucher thật:** Giá khuyến mãi thật trên từng sản phẩm (`SalePrice < UnitPrice`) và hệ thống mã giảm giá (`Vouchers`) theo % hoặc số tiền cố định, có giới hạn lượt dùng, đơn tối thiểu và thời hạn hiệu lực.
  - **Báo cáo & Xuất file thật:** Dashboard KPI (Doanh thu, Giá vốn, Lợi nhuận gộp, Số đơn, Tồn thấp), biểu đồ doanh thu/lợi nhuận theo ngày/tháng, Top sản phẩm bán chạy, xuất báo cáo ra Excel (`.xlsx`) và PDF.
- **Bảo mật chuẩn Production:** Hash mật khẩu, JWT Access Token + Refresh Token (lưu HttpOnly Cookie), phân quyền RBAC ở server cho 4 vai trò (`Admin`, `Cashier`, `Warehouse`, `Customer`), validate toàn bộ input, upload ảnh an toàn, không tin giá hay `UserId` từ client.

### Ngoài phạm vi giai đoạn này (Non-Goals — để Phase 2)
- Đánh giá sản phẩm (Reviews/Ratings) và Danh sách yêu thích (Wishlist).
- Quản lý đa chi nhánh / đa kho hàng.
- Live chat khách hàng, đăng nhập mạng xã hội (Google/Facebook OAuth).

### Anti-Goals (Tuyệt đối tránh)
- Không dùng số liệu giả, biểu đồ hardcode, nhãn `-10%` hay giá gạch ngang giả trên UI.
- Không để bất kỳ endpoint quản trị nào thiếu kiểm tra `[Authorize(Roles = ...)]` ở server.
- Không tin tưởng đơn giá, tổng tiền, số tiền giảm giá hay `CustomerId` do client gửi lên.
- Không commit chuỗi kết nối có mật khẩu thật hoặc secret key vào Git.
- Không bày phẳng 19 màn hình CRUD danh mục nhỏ lẻ ra sidebar quản trị.

---

## 3. Ràng buộc kỹ thuật & Môi trường (Constraints)

- **SDK/Runtime đã xác minh trên máy:**
  - `.NET SDK 8.0.403` → Backend dùng chính xác **`net8.0`** và bộ gói **EF Core `8.0.x`** đồng bộ (không trộn lẫn EF Core 9).
  - `Node.js v24.21.0` & `npm 11.19.0` → Frontend dùng **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS + shadcn/ui**.
  - **SQL Server** (`(local)\sqlexpress` làm cấu hình mẫu trong `appsettings.Development.json.example`, không commit mật khẩu thật; cấu hình cục bộ qua `dotnet user-secrets` hoặc `.env.local`).
- **Tổ chức Git & Repo (do người dùng chọn):**
  - Làm việc trên **nhánh mới `revamp-v2`** (giữ nguyên mã nguồn cũ trên `master` làm bản lưu trữ).
  - Trên `revamp-v2`, cấu trúc Monorepo sạch tại gốc gồm `backend/`, `frontend/`, `docs/`, loại bỏ thư mục lồng 3 cấp cũ và các file nhị phân backup DB (`DB_QLBH`) + `.vs/`.
- **Ngôn ngữ:** Giao diện người dùng hoàn toàn bằng **tiếng Việt tự nhiên**, định dạng tiền tệ `VNĐ` (`10.500 đ`); định danh code (class, file, API route, bảng DB) dùng **tiếng Anh chuẩn** nhất quán.

---

## 4. Phương án kiến trúc đã cân nhắc & Lựa chọn

| Phương án | Mô tả | Đánh đổi (Tradeoffs) | Trạng thái |
|---|---|---|---|
| **1. Modular Layered ASP.NET Core 8 Web API + EF Core 8 Code-First + Next.js Monorepo** | Tách 2 ứng dụng rõ ràng (`backend/`, `frontend/`). Backend phân tầng gọn: `Controllers → Services → Data/EF Core 8` với DTO/Validation/Middleware chuẩn. CSDL SQL Server chuẩn hóa bằng Code-First Migrations + Seeder tự động. | Cân bằng tốt nhất giữa độ chuẩn chuyên nghiệp, tốc độ triển khai, khả năng test và dễ bảo trì. Ít boilerplate dư thừa. | **Đã chọn** |
| **2. Clean Architecture + CQRS/MediatR (4 projects) + Next.js** | Tách 4 project (`Domain`, `Application`, `Infrastructure`, `WebAPI`) với Command/Query Handler riêng. | Đẹp về mặt lý thuyết enterprise nhưng tăng ~35–40% file boilerplate cho quy mô cửa hàng bán lẻ, kéo dài thời gian triển khai. | Loại |
| **3. Giữ 19 bảng SQL cũ (Database-First) + bọc Web API** | Giữ schema và Stored Proc cũ, chỉ `ALTER TABLE` thêm cột mới. | Giữ tương thích DB cũ nhưng giữ lại nợ kỹ thuật (khóa chính không `IDENTITY`, vòng lặp `WHILE`, bảng phụ rời rạc). | Loại |

---

## 5. Kiến trúc hệ thống & Cấu trúc Monorepo

```text
/ (nhánh revamp-v2)
├── docs/
│   ├── specs/
│   │   └── 2026-12-25-shop-giai-khat-revamp-design.md
│   └── plans/
│       └── 2026-12-25-shop-giai-khat-revamp-plan.md
├── backend/
│   ├── ShopGiaiKhat.sln
│   ├── src/ShopGiaiKhat.Api/
│   │   ├── Program.cs
│   │   ├── Common/                 # ApiResponse<T>, PagedResult<T>, Exceptions, Constants
│   │   ├── Configurations/         # JwtSettings, VietQrSettings, VnpaySettings, UploadSettings
│   │   ├── Data/
│   │   │   ├── AppDbContext.cs
│   │   │   ├── Entities/           # 16 entity chuẩn hóa với Navigation Properties
│   │   │   ├── Configurations/     # IEntityTypeConfiguration<T>
│   │   │   ├── Migrations/         # EF Core 8 Code-First Migrations
│   │   │   └── Seed/DbSeeder.cs    # Tự động nạp dữ liệu Shop Giải Khát
│   │   ├── DTOs/                   # Tách theo module: Auth, Catalog, Orders, Pos, Inventory, Vouchers, Reports
│   │   ├── Services/               # Interfaces + Implementations theo nghiệp vụ
│   │   ├── Helpers/                # VnpayHelper, VietQrHelper, PdfInvoiceGenerator (QuestPDF), ExcelReportExporter (ClosedXML), SafeFileStorage
│   │   ├── Middleware/             # GlobalExceptionMiddleware (RFC 7807 ProblemDetails)
│   │   └── Controllers/            # REST API v1 (/api/v1/...)
│   └── tests/ShopGiaiKhat.Tests/   # xUnit + WebApplicationFactory + EF Core InMemory/SQLite tests
└── frontend/
    ├── package.json
    ├── next.config.ts
    └── src/
        ├── app/
        │   ├── (storefront)/       # /, /products, /products/[slug], /checkout, /orders, /orders/[code], /profile, /login, /register
        │   └── admin/              # /admin, /admin/pos, /admin/orders, /admin/products, /admin/purchases, /admin/inventory, /admin/vouchers, /admin/customers, /admin/staff, /admin/catalog, /admin/reports
        ├── components/
        │   ├── ui/                 # shadcn/ui primitives
        │   ├── storefront/         # Navbar, HeroBanner, ProductCard, FilterBar, CartDrawer, VietQrModal
        │   └── admin/              # AdminSidebar, KpiCards, RevenueChart, PosTerminal, OrderDetailDrawer, InvoicePrintButton
        ├── lib/                    # api-client.ts (fetch wrapper + auto refresh), format.ts (VNĐ, date), auth.ts
        ├── stores/                 # cart-store.ts, pos-store.ts, auth-store.ts (Zustand)
        └── types/                  # TypeScript API contracts khớp DTO backend
```

---

## 6. Thiết kế CSDL chuẩn hóa (SQL Server — EF Core 8 Code-First)

Tất cả khóa chính dạng số đều dùng `IDENTITY(1,1)` (trừ `Countries.Code` là `VARCHAR(10)` chuẩn ISO). Mọi bảng chính có `CreatedAt`, `UpdatedAt` (UTC). Các bảng dễ xóa nhầm (`Products`, `Users`, `Suppliers`, `Vouchers`) dùng soft delete (`IsDeleted`).

### 6.1. Nhóm Địa lý & Danh mục sản phẩm
1. **`Provinces`**: `Id (PK)`, `Code`, `Name` (Hồ Chí Minh, Hà Nội, Đà Nẵng, Khánh Hòa...).
2. **`Wards`**: `Id (PK)`, `Name`, `ProvinceId (FK → Provinces)`.
3. **`Countries`**: `Code (PK, VARCHAR 10)`, `Name` (`VN`, `US`, `TH`, `JP`, `KR`...).
4. **`ProductGroups`**: `Id (PK)`, `Name`, `Slug (Unique)`, `DisplayOrder` (Nước ngọt có gas, Nước tăng lực, Trà đóng chai, Nước suối, Nước trái cây, Cà phê lon...).
5. **`Categories`**: `Id (PK)`, `Name`, `Slug (Unique)`, `ProductGroupId (FK → ProductGroups)`.
6. **`Brands`**: `Id (PK)`, `Name`, `CountryCode (FK → Countries)`.
7. **`Units`**: `Id (PK)`, `Name` (Lon, Chai, Lốc 6, Thùng 24, Hộp...).
8. **`Products`**:
   - `Id (PK)`, `Sku (Unique, VARCHAR 32)`, `Name (NVARCHAR 200)`, `Slug (Unique)`, `Description (NVARCHAR 2000)`
   - `UnitPrice (DECIMAL 18,0)` — giá bán gốc
   - `SalePrice (DECIMAL 18,0, nullable)` — giá khuyến mãi thật (chỉ hợp lệ khi `< UnitPrice`)
   - `CostPrice (DECIMAL 18,0)` — giá vốn bình quân gia quyền
   - `StockQuantity (INT, >= 0)`, `LowStockThreshold (INT, default 20)`
   - `ImageUrl (NVARCHAR 500, nullable)`
   - `Status` (`Active | Inactive | OutOfStock`)
   - `CategoryId (FK)`, `BrandId (FK)`, `UnitId (FK)`
   - `RowVersion (TIMESTAMP / ConcurrencyCheck)` — chống race condition tồn kho
   - `IsDeleted`, `CreatedAt`, `UpdatedAt`
   - *Index:* `IX_Products_Slug`, `IX_Products_CategoryId_Status`, `IX_Products_Name`.

### 6.2. Nhóm Người dùng, Phân quyền & Đối tác
*(Quyết định thiết kế của builder — xem mục 9: Gộp bảng nhân viên & khách hàng thành bảng `Users` thống nhất thay vì tách 2 hệ thống login riêng biệt để chuẩn hóa RBAC & RefreshToken.)*

9. **`Users`**:
   - `Id (PK)`, `Username (Unique, VARCHAR 50)`, `PasswordHash (NVARCHAR 255)`, `FullName (NVARCHAR 100)`, `Phone (VARCHAR 15)`, `Email (VARCHAR 150, nullable)`, `AvatarUrl (NVARCHAR 500, nullable)`
   - `Role` (`Admin | Cashier | Warehouse | Customer`)
   - `Address (NVARCHAR 255, nullable)`, `WardId (FK → Wards, nullable)`
   - `IsActive (BIT, default 1)`, `IsDeleted (BIT, default 0)`, `CreatedAt`, `UpdatedAt`
10. **`RefreshTokens`**:
    - `Id (PK)`, `UserId (FK → Users)`, `TokenHash (VARCHAR 128, Unique)`, `ExpiresAt`, `RevokedAt (nullable)`, `CreatedAt`.
11. **`Suppliers`**:
    - `Id (PK)`, `Name`, `Phone`, `Email`, `Address`, `WardId (FK → Wards)`, `IsDeleted`, `CreatedAt`, `UpdatedAt`.

### 6.3. Nhóm Khuyến mãi, Đơn hàng & Tồn kho
12. **`Vouchers`**:
    - `Id (PK)`, `Code (Unique, VARCHAR 32)`, `Name`, `DiscountType` (`Percentage | FixedAmount`), `DiscountValue (DECIMAL 18,2)`, `MaxDiscountAmount (DECIMAL 18,0, nullable)`, `MinOrderAmount (DECIMAL 18,0, default 0)`, `UsageLimit (INT, nullable)`, `UsageLimitPerUser (INT, nullable, default 1)`, `UsedCount (INT, default 0)`, `StartAt`, `EndAt`, `IsActive`, `IsDeleted`, `RowVersion`.
13. **`SalesOrders`**:
    - `Id (PK)`, `OrderCode (Unique, VARCHAR 30, vd: DH20261225-0001)`, `Channel` (`Online | POS`)
    - `CustomerId (FK → Users, nullable cho khách lẻ POS)`, `StaffId (FK → Users, nullable cho đơn Online)`
    - `RecipientName`, `RecipientPhone`, `ShippingAddress (nullable)`, `WardId (FK → Wards, nullable)`, `Note (NVARCHAR 500, nullable)`
    - `Subtotal (DECIMAL 18,0)`, `DiscountAmount (DECIMAL 18,0)`, `ShippingFee (DECIMAL 18,0)`, `TotalAmount (DECIMAL 18,0)`
    - `VoucherId (FK → Vouchers, nullable)`, `VoucherCodeSnapshot (VARCHAR 32, nullable)`
    - `PaymentMethod` (`COD | VietQR | VNPay | Cash`), `PaymentStatus` (`Pending | Paid | Failed | Refunded`), `PaymentTransactionRef (VARCHAR 100, nullable)`, `PaymentExpiresAt (nullable)`, `PaidAt (nullable)`, `CompletedAt (nullable)`
    - `OrderStatus` (`Pending | Confirmed | Packing | Shipping | Completed | Cancelled`), `CancelReason (nullable)`
    - `CashReceived (DECIMAL 18,0, nullable)`, `ChangeAmount (DECIMAL 18,0, nullable)` (cho POS)
    - `CreatedAt`, `UpdatedAt`
    - *Index:* `IX_SalesOrders_OrderCode`, `IX_SalesOrders_CustomerId_CreatedAt`, `IX_SalesOrders_OrderStatus_CompletedAt`, `IX_SalesOrders_PaymentStatus_PaymentExpiresAt`.
14. **`SalesOrderItems`**:
    - `Id (PK)`, `SalesOrderId (FK → SalesOrders)`, `ProductId (FK → Products)`, `ProductNameSnapshot`, `UnitNameSnapshot`, `UnitPriceSnapshot (DECIMAL 18,0)`, `CostPriceSnapshot (DECIMAL 18,0)`, `Quantity (INT)`, `LineTotal (DECIMAL 18,0)`.
    - *Ghi chú:* Lưu `CostPriceSnapshot` tại thời điểm bán đảm bảo báo cáo lợi nhuận lịch sử luôn chính xác kể cả khi giá nhập thay đổi sau này.
15. **`PurchaseOrders`** & **`PurchaseOrderItems`**:
    - `PurchaseOrders`: `Id (PK)`, `OrderCode (Unique, vd: PN20261225-0001)`, `SupplierId (FK)`, `StaffId (FK)`, `Status` (`Draft | Ordered | Received | Cancelled`), `TotalAmount`, `Note`, `ReceivedAt (nullable)`, `CreatedAt`, `UpdatedAt`.
    - `PurchaseOrderItems`: `Id (PK)`, `PurchaseOrderId (FK)`, `ProductId (FK)`, `Quantity (INT)`, `ImportUnitPrice (DECIMAL 18,0)`, `LineTotal (DECIMAL 18,0)`.
16. **`InventoryTransactions`**:
    - `Id (PK)`, `ProductId (FK)`, `ChangeQuantity (INT, +/-)`, `StockBefore (INT)`, `StockAfter (INT)`, `Reason` (`PurchaseImport | OnlineSale | PosSale | OrderCancelRestock | ManualAdjustment`), `ReferenceCode (VARCHAR 30, nullable)`, `CreatedByUserId (FK → Users, nullable)`, `Note (NVARCHAR 255, nullable)`, `CreatedAt`.

---

## 7. Luồng nghiệp vụ cốt lõi & Bảo mật

### 7.1. Xác thực & Phân quyền (Auth & RBAC)
- **Mật khẩu:** Hash bằng `BCrypt.Net-Next` (work factor 11). Tuyệt đối không lưu/trả mật khẩu ra API hay HTML.
- **Token & Kiến trúc Same-Origin Proxy:** JWT Access Token (hết hạn 15 phút) + Refresh Token xoay vòng (hết hạn 7 ngày, lưu hash trong DB) đặt trong **HttpOnly, SameSite=Lax Cookie** (`Secure = !env.IsDevelopment()`, hỗ trợ thêm Bearer header cho Swagger/test). Frontend Next.js cấu hình `rewrites` chuyển tiếp `/api/v1/:path*` và `/uploads/:path*` về Backend nội bộ (`BACKEND_INTERNAL_URL`, mặc định `http://localhost:5000`), giúp trình duyệt luôn giao tiếp **same-origin** không gặp lỗi mất cookie cross-site; đồng thời Backend vẫn bật CORS theo danh sách origin cho phép.
- **Ma trận phân quyền server-side (`[Authorize(Roles = ...)]`):**
  - `Public`: Xem danh sách/chi tiết sản phẩm (ẩn `CostPrice`), nhóm/loại/hãng, địa lý Tỉnh/Xã, kiểm tra mã voucher (preview), đăng ký/đăng nhập.
  - `Customer`: Quản lý hồ sơ của **chính mình** (lấy `UserId` từ JWT claim `NameIdentifier`, chặn tuyệt đối IDOR), đặt đơn online, xem lịch sử & hủy đơn của chính mình khi đang `Pending` và chưa `Paid`.
  - `Cashier`: Toàn bộ POS bán tại quầy & in hóa đơn PDF, xem/cập nhật trạng thái Đơn bán hàng, xác nhận đã nhận tiền VietQR, xem khách hàng, xem dashboard **doanh số** (server DTO ẩn tuyệt đối `CostPrice`, `CostPriceSnapshot` và `GrossProfit`).
  - `Warehouse`: Quản lý Sản phẩm (CRUD + upload ảnh + chỉnh kho thủ công có lý do, được xem `CostPrice` phục vụ nhập kho), Danh mục (Nhóm/Loại/Hãng/ĐVT/NCC), Đơn nhập hàng & xác nhận nhập kho, xem Nhật ký kho & cảnh báo tồn thấp.
  - `Admin`: Toàn quyền tất cả module trên + hoàn tiền thủ công đơn đã `Paid`, quản lý Nhân viên/Phân quyền, Voucher/Khuyến mãi, Báo cáo doanh thu–giá vốn–lợi nhuận đầy đủ & xuất Excel/PDF.

### 7.2. Quy tắc Tồn kho & Tính tiền an toàn (Concurrency & Integrity)
- **Không bao giờ tin giá từ client:** Khi Checkout online hoặc thanh toán POS, server luôn nạp sản phẩm từ DB, tính giá bán hiệu lực `EffectivePrice = (SalePrice.HasValue && SalePrice < UnitPrice) ? SalePrice.Value : UnitPrice`, kiểm tra Voucher hợp lệ trên server, tính lại `Subtotal`, `DiscountAmount`, `ShippingFee`, `TotalAmount`.
- **Quy cách đơn vị tính (SKU):** Mỗi `Product` tương ứng **1 SKU & 1 Đơn vị tính (`UnitId`)** có tồn kho độc lập (vd. Coca-Cola Lon và Coca-Cola Thùng 24 là 2 SKU riêng biệt — khớp trực tiếp mô hình cửa hàng giải khát cũ, tránh phức tạp hóa quy đổi đa đơn vị).
- **Quy tắc cộng dồn Voucher:** Voucher áp dụng lên `Subtotal` sau khi đã tính `SalePrice` sản phẩm, kiểm tra `Subtotal >= MinOrderAmount`, giới hạn `DiscountAmount <= Subtotal` (không để tổng tiền âm). Với khách đăng nhập online, kiểm tra thêm số lần khách này đã dùng voucher đó (không tính đơn `Cancelled`) `< UsageLimitPerUser`.
- **Trừ kho nguyên tử (Atomic Stock Deduction — tương thích đa provider SQL Server & SQLite test):** Thực hiện trong DB transaction, truyền tham số `@now = DateTime.UtcNow` từ C# (không dùng hàm đặc thù `GETUTCDATE()` trong raw SQL để integration test SQLite và production SQL Server chạy cùng 1 câu lệnh):
  ```sql
  UPDATE Products
  SET StockQuantity = StockQuantity - {qty}, UpdatedAt = {now}
  WHERE Id = {id} AND IsDeleted = 0 AND Status = 'Active' AND StockQuantity >= {qty}
  ```
  Nếu `rowsAffected == 0` → rollback toàn bộ transaction và trả `409 Conflict` nêu rõ sản phẩm không đủ tồn kho.
- **Áp dụng Voucher nguyên tử:**
  ```sql
  UPDATE Vouchers
  SET UsedCount = UsedCount + 1
  WHERE Id = {id} AND IsActive = 1 AND IsDeleted = 0
    AND {now} >= StartAt AND {now} <= EndAt
    AND (UsageLimit IS NULL OR UsedCount < UsageLimit)
  ```
  Chống lỗi 2 khách dùng vượt giới hạn `UsageLimit` cùng lúc.
- **Nhập kho (`PurchaseOrder` → `Received`):** Trong transaction: cộng `StockQuantity`, cập nhật `CostPrice` theo công thức **giá vốn bình quân gia quyền** `((oldStock * oldCost) + (importQty * importPrice)) / (oldStock + importQty)`, ghi `InventoryTransactions` (`PurchaseImport`). Không cho nhận kho 2 lần (idempotent guard).
- **Hủy đơn, Hết hạn thanh toán & Hoàn tiền (`Refunded`):**
  - **Hủy đơn chưa thanh toán (`Pending`/`Confirmed` → `Cancelled`):** Trong transaction: hoàn lại `StockQuantity`, giảm `Voucher.UsedCount` nếu có (`UsedCount > 0`), ghi `InventoryTransactions` (`OrderCancelRestock`). Khách hàng chỉ được tự hủy đơn của mình khi `OrderStatus == Pending && PaymentStatus == Pending`.
  - **Tự động hủy đơn quá hạn thanh toán:** Đơn `VNPay` có `PaymentExpiresAt = CreatedAt + 15 phút`, đơn `VietQR` có `PaymentExpiresAt = CreatedAt + 30 phút`. Worker nền `OrderExpirationBackgroundService` (`BackgroundService`, chạy mỗi 60 giây) tự động tìm đơn quá hạn chưa `Paid` → hủy đơn, hoàn kho và hoàn lượt voucher nguyên tử.
  - **Hoàn tiền thủ công (`Admin` only):** Với đơn đã `Paid` (Online hoặc POS), chỉ `Admin` được thực hiện thao tác `POST /api/v1/orders/{id}/refund` (bắt buộc nhập lý do) → chuyển `PaymentStatus = Refunded`, `OrderStatus = Cancelled`, hoàn kho (`OrderCancelRestock`) và hoàn lượt voucher nếu có (hoàn tiền thực tế qua ngân hàng/quầy do kế toán xử lý ngoài hệ thống).

### 7.3. Thanh toán (COD / VietQR / VNPay Sandbox / POS)
- **COD:** `OrderStatus = Pending`, `PaymentStatus = Pending`, `PaymentExpiresAt = null`. Khi đơn chuyển sang `Completed`, tự động cập nhật `PaymentStatus = Paid`, `PaidAt = UtcNow`, `CompletedAt = UtcNow`.
- **VietQR động:** Sau khi tạo đơn (`PaymentExpiresAt = +30 phút`), API trả về thông tin ngân hàng + URL ảnh QR chuẩn VietQR (`https://img.vietqr.io/image/{BankId}-{AccountNo}-compact2.png?amount={TotalAmount}&addInfo={OrderCode}&accountName={AccountName}`). Khách quét QR ngay trên màn hình kết quả đơn; thu ngân/admin đối soát và bấm "Xác nhận đã thanh toán" → `PaymentStatus = Paid`, `PaidAt = UtcNow`.
- **VNPay Sandbox + Chế độ Mock nội bộ cho Local Dev:** `VnpayHelper` ký HMAC-SHA512 chuyển hướng sang cổng VNPay Sandbox; cả `/api/v1/payments/vnpay-return` và `/api/v1/payments/vnpay-ipn` đều dùng chung 1 hàm xác nhận thanh toán idempotent (xác thực chữ ký HMAC-SHA512 + đối chiếu `OrderCode` + `vnp_Amount == TotalAmount * 100`) trước khi cập nhật `PaymentStatus = Paid`. Nếu thất bại/hủy → `PaymentStatus = Failed`, hoàn kho và `OrderStatus = Cancelled`. Khi chạy local chưa có tunnel public (`VnpaySettings:UseMockGateway = true`, chỉ kích hoạt khi cấu hình rõ trong Development), Backend trỏ sang trang giả lập cổng VNPay nội bộ cho phép bấm "Thanh toán thành công" / "Hủy giao dịch" để test end-to-end với đúng chữ ký HMAC-SHA512 thật.
- **POS tại quầy:** Chọn `Cash` (nhập tiền khách đưa ≥ tổng tiền, tự tính tiền thừa) hoặc `VietQR`, tạo đơn ngay với `Channel = POS`, `OrderStatus = Completed`, `PaymentStatus = Paid`, `PaidAt = CompletedAt = UtcNow`, và xuất PDF hóa đơn qua `GET /api/v1/orders/{id}/invoice-pdf` (QuestPDF).

### 7.4. Upload ảnh an toàn
- Chỉ chấp nhận đuôi `.jpg`, `.jpeg`, `.png`, `.webp`, dung lượng ≤ 5MB, kiểm tra magic bytes (header file ảnh thật).
- Lưu bằng tên `Guid.NewGuid().ToString("N") + ext` trong `wwwroot/uploads/products/`.
- Khi xóa ảnh cũ, luôn lấy `Path.GetFileName(entity.ImageUrl)` từ bản ghi DB (tuyệt đối không nhận đường dẫn file từ request) để triệt tiêu Path Traversal.

### 7.5. Báo cáo & Xuất Excel / PDF
- **Tiêu chí ghi nhận Doanh thu & Lợi nhuận:** Chỉ ghi nhận các đơn có **`OrderStatus == Completed`** (loại trừ đơn đang chờ giao, đã hủy hoặc hoàn tiền), gom nhóm theo mốc **`CompletedAt`** (đơn POS có `CompletedAt == CreatedAt`).
- **Dashboard & Reports API (`/api/v1/reports/...`):**
  - Endpoint `GET /api/v1/reports/dashboard` (cho `Admin` & `Cashier`): Trả KPI doanh thu, số đơn (`Online`/`POS`), giá trị đơn trung bình, biểu đồ doanh thu theo ngày/tháng, top 10 sản phẩm bán chạy, cảnh báo sắp hết hàng. Riêng `TotalCost`, `GrossProfit`, `ProfitMarginPercent` **chỉ được tính và trả về khi user có role `Admin`** (`null` với `Cashier`).
  - Endpoint `GET /api/v1/reports/export/excel` & `GET /api/v1/reports/export/pdf` (`[Authorize(Roles = "Admin")]`): Xuất báo cáo doanh thu–giá vốn–lợi nhuận bằng ClosedXML (`.xlsx` gồm 3 sheet: Tổng quan, Chi tiết đơn hàng, Top sản phẩm) và QuestPDF (hỗ trợ tiếng Việt).

---

## 8. Thiết kế Giao diện & Trải nghiệm (UI/UX — Shop Giải Khát)

### 8.1. Ngôn ngữ thị giác (Visual System)
- **Phong cách:** Tươi mát, sạch sẽ, năng động đúng tinh thần **Shop Giải Khát** — nền sáng (`#F8FAFC` / `#FFFFFF`), màu chủ đạo **Teal tươi mát (`#0D9488`)** gợi cảm giác giải khát sảng khoái, kết hợp màu nhấn **Cam Citrus (`#F97316`)** cho nút CTA / nhãn khuyến mãi thật, và chữ Slate đậm (`#0F172A`) độ tương phản cao.
- **Typography:** Font `Be Vietnam Pro` (Google Fonts qua `next/font`) hỗ trợ dấu tiếng Việt sắc nét ở mọi kích thước.
- **Phản hồi người dùng:** Mọi thao tác đều dùng **Sonner Toast** + skeleton loading + trạng thái empty state rõ ràng, không bao giờ reload trang khi thêm/sửa giỏ hàng.

### 8.2. Trải nghiệm Khách hàng (`(storefront)`)
- **Navbar cố định hiện đại (Mobile-first):** Logo Shop Giải Khát, thanh tìm kiếm thông minh (debounce + gợi ý sản phẩm kèm ảnh/giá), menu nhanh theo Nhóm đồ uống, nút Giỏ hàng có badge số lượng mở **Cart Drawer** trượt từ phải, và menu Tài khoản (hoặc nút vào Admin nếu có quyền nhân viên).
- **Trang chủ (`/`):**
  - Hero Banner nổi bật + CTA dẫn xuống danh mục/khuyến mãi.
  - Thanh truy cập nhanh theo Nhóm đồ uống (Nước ngọt, Trà, Tăng lực, Nước suối, Cà phê...).
  - Khối **Ưu đãi đang mở** (chỉ hiện sản phẩm có `SalePrice < UnitPrice` thật và mã Voucher còn hiệu lực có nút "Sao chép mã").
  - Lưới sản phẩm nổi bật/bán chạy (Card hiển thị ảnh tỉ lệ chuẩn, tên hãng/đơn vị tính, giá thật + gạch giá gốc *chỉ khi có khuyến mãi*, trạng thái còn/hết hàng, nút "+ Thêm vào giỏ" không reload).
- **Trang danh mục sản phẩm (`/products`):** Sidebar/Drawer bộ lọc (Nhóm SP, Loại SP, Hãng SX, Khoảng giá, Chỉ hiện hàng đang giảm giá/còn hàng), Sắp xếp (Mới nhất, Giá thấp→cao, Giá cao→thấp, Bán chạy), Phân trang chuẩn.
- **Chi tiết sản phẩm (`/products/[slug]`):** Ảnh lớn sắc nét, đầy đủ thông tin (Hãng, Xuất xứ, Đơn vị tính, SKU, Tồn kho thực tế), bộ chọn số lượng giới hạn theo tồn kho, nút "Thêm vào giỏ" & "Mua ngay", khối sản phẩm cùng loại.
- **Checkout (`/checkout`):** Bố cục 2 cột rõ ràng — Trái: Thông tin nhận hàng (tự điền từ hồ sơ, chọn Tỉnh → Xã cascading), Ghi chú, Chọn phương thức thanh toán (COD / VietQR / VNPay); Phải: Tóm tắt đơn hàng, ô nhập & kiểm tra mã Voucher trực tiếp, tính phí ship (miễn phí từ 200.000đ, dưới mức đó 20.000đ) và tổng thanh toán.
- **Đơn hàng của tôi (`/orders`, `/orders/[code]`):** Hiển thị badge đúng theo trạng thái thực tế (`Chờ xác nhận`, `Đang giao`, `Hoàn tất`, `Đã hủy`...), hiển thị lại mã VietQR nếu chưa thanh toán, nút hủy đơn (có modal xác nhận) khi đơn đang `Pending`.

### 8.3. Trải nghiệm Quản trị & POS (`/admin`)
- **Sidebar gọn gàng 8 mục thay vì 19 mục rời rạc:**
  1. `Tổng quan` (`/admin`) — KPI thật + Biểu đồ Doanh thu & Lợi nhuận + Cảnh báo sắp hết hàng + Đơn mới nhất.
  2. `Bán tại quầy (POS)` (`/admin/pos`) — Màn hình 2 cột tối ưu thao tác nhanh (trái: tìm kiếm/lọc nhanh theo nhóm + lưới sản phẩm có ảnh & tồn kho; phải: giỏ POS, chọn/tìm khách hàng hoặc khách lẻ, áp voucher, nhập tiền khách đưa với các nút mệnh giá gợi ý 50k/100k/200k/500k, hoàn tất & mở in hóa đơn PDF ngay).
  3. `Đơn bán hàng` (`/admin/orders`) — Bảng lọc theo trạng thái/kênh (Online/POS)/tìm kiếm; bấm xem chi tiết mở đầy đủ thông tin khách, danh sách món, cập nhật trạng thái đơn/thanh toán, nút in hóa đơn PDF.
  4. `Sản phẩm` (`/admin/products`) — Bảng/lưới sản phẩm có lọc, tìm kiếm, upload ảnh preview ngay, giá bán/giá sale/giá vốn/tồn kho.
  5. `Nhập hàng & Kho` (`/admin/purchases` & `/admin/inventory`) — Tạo phiếu nhập hàng gồm nhiều sản phẩm trên 1 màn hình, nút "Xác nhận nhập kho" tự động cộng tồn; tab Nhật ký biến động kho & điều chỉnh tồn thủ công.
  6. `Khuyến mãi (Voucher)` (`/admin/vouchers`) — Quản lý mã giảm giá, theo dõi lượt sử dụng `UsedCount / UsageLimit`, bật/tắt nhanh.
  7. `Danh mục & Đối tác` (`/admin/catalog`, `/admin/customers`, `/admin/staff`) — Gom Nhóm SP, Loại SP, Hãng SX, Đơn vị tính, Nhà cung cấp thành **1 trang nhiều Tab** gọn gàng thay vì 7–10 trang rời rạc; quản lý Khách hàng & Nhân viên phân quyền rõ ràng.
  8. `Báo cáo` (`/admin/reports`) — Chọn khoảng ngày, xem biểu đồ Doanh thu/Lợi nhuận/Top SP và bấm xuất **Excel (`.xlsx`)** hoặc **PDF**.

---

## 9. Các quyết định kỹ thuật do Builder đề xuất (Cần bạn xem qua)

Những quyết định hợp lý dưới đây đã được chốt sẵn để kế hoạch triển khai không bị mơ hồ (bạn có thể yêu cầu đổi bất kỳ mục nào trước khi phê duyệt):
1. **Gộp bảng `NhanVien` & `KhachHang` thành bảng `Users` thống nhất** với trường `Role` (`Admin`, `Cashier`, `Warehouse`, `Customer`) để dùng chung cơ chế JWT/RefreshToken/đổi mật khẩu và phân quyền RBAC sạch sẽ.
2. **Xác thực bằng JWT + Refresh Token lưu trong `HttpOnly Cookie`** (an toàn hơn `localStorage`, chống XSS đánh cắp token) kèm CORS cấu hình chặt cho origin Frontend.
3. **Giá vốn sản phẩm tính theo Bình quân gia quyền (Weighted Average Cost)** khi xác nhận nhập kho `PurchaseOrder`, và lưu snapshot `CostPriceSnapshot` vào `SalesOrderItems` để báo cáo lợi nhuận không bị sai lệch theo thời gian.
4. **Quy tắc phí giao hàng Online mặc định:** Miễn phí ship cho đơn hàng từ `200.000 đ` trở lên; dưới `200.000 đ` phí ship cố định `20.000 đ` (đơn POS tại quầy phí ship luôn `0 đ`).
5. **Thư viện xuất file & PDF trên Backend:** Dùng **QuestPDF** (MIT/Community License miễn phí) cho hóa đơn POS & báo cáo PDF, và **ClosedXML** cho xuất báo cáo Excel `.xlsx`.
6. **Gom các danh mục phụ (Nhóm SP, Loại SP, Hãng SX, ĐVT, NCC) vào một trang Quản lý Danh mục dạng Tab**; Tỉnh/Xã nạp sẵn qua Seeder (không cần phình to sidebar).
7. **Di chuyển ảnh sản phẩm cũ (`wwwroot/images/uploads/*.jpg|png`)** sang thư mục ảnh mẫu của bản v2 để dữ liệu Seeder có sẵn hình ảnh trực quan ngay lần chạy đầu tiên.
8. **Giao tiếp Frontend ↔ Backend qua Next.js Same-Origin Proxy (`/api/v1/*`)** để `HttpOnly; SameSite=Lax` cookie hoạt động mượt ở cả dev và production.
9. **Tự động hủy đơn `VietQR`/`VNPay` quá hạn (15–30 phút)** qua `OrderExpirationBackgroundService` để không bị khóa tồn kho/voucher vĩnh viễn; hỗ trợ **Mock VNPay Gateway** (chỉ bật ở môi trường Dev) để test trọn luồng ký HMAC-SHA512 mà không cần ngrok.
10. **Ghi nhận doanh thu/lợi nhuận theo `OrderStatus == Completed` (mốc `CompletedAt`)**, ẩn hoàn toàn `CostPrice` & `GrossProfit` khỏi role `Cashier`, giữ **1 SKU = 1 Đơn vị tính**, và dùng **SQLite in-memory** với tham số `@now` trong Integration Test để `dotnet test` chạy độc lập mọi lúc mà vẫn test thật transaction & atomic stock deduction.

---

## 10. Phần để dành cho giai đoạn triển khai (Left to the Builder)
- Chi tiết micro-animation, spacing, responsive breakpoints cụ thể trong Tailwind/shadcn.
- Cấu trúc chi tiết từng DTO nội bộ ngoài các contract API chính đã định nghĩa trong kế hoạch.
- Thiết kế mẫu giao diện hóa đơn PDF A5/80mm cụ thể (miễn đủ tên cửa hàng, mã đơn, ngày giờ, nhân viên/khách, bảng món, giảm giá, tổng tiền, tiền khách đưa/tiền thừa).
