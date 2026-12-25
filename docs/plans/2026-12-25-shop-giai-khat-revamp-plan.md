# Shop Giải Khát v2 (Revamp Toàn Diện) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng lại toàn bộ hệ thống Shop Giải Khát thành nền tảng bán lẻ & thương mại điện tử hoàn chỉnh (Storefront, Checkout COD/VietQR/VNPay, POS tại quầy + in hóa đơn PDF, Tồn kho tự động, Voucher thật, Báo cáo doanh thu–lợi nhuận & xuất Excel/PDF) trên kiến trúc hiện đại tách Backend ASP.NET Core 8 Web API và Frontend Next.js 15 App Router.

**Architecture:** Monorepo sạch trên nhánh `revamp-v2` gồm `backend/` (Modular Layered ASP.NET Core 8 Web API: Controllers → Services → EF Core 8 Code-First SQL Server + BackgroundService) và `frontend/` (Next.js 15 App Router + TypeScript + Tailwind CSS + shadcn/ui + TanStack Query + Zustand + Recharts). Trình duyệt giao tiếp same-origin qua Next.js `rewrites` (`/api/v1/*`, `/uploads/*`) giúp `HttpOnly; SameSite=Lax` JWT/RefreshToken cookies hoạt động an toàn ở cả dev và production.

**Tech Stack:** .NET 8.0 (`net8.0`), EF Core `8.0.x` (`SqlServer`, `Sqlite` cho test, `Tools`), `BCrypt.Net-Next`, `QuestPDF`, `ClosedXML`, `xUnit`, `Microsoft.AspNetCore.Mvc.Testing`; Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, TanStack Query v5, Zustand, React Hook Form + Zod, Recharts, Lucide React, Sonner, Vitest / Playwright smoke checks.

**Spec:** `docs/specs/2026-12-25-shop-giai-khat-revamp-design.md`

---

## Global Constraints

- Target runtime đã xác minh trên workstation: **`.NET SDK 8.0.403`** (`net8.0`, toàn bộ package EF Core dùng đồng bộ `8.0.x`) và **`Node.js v24.21.0`**.
- Toàn bộ giao diện hiển thị tiếng Việt tự nhiên, định dạng tiền tệ `VNĐ` (`10.500 đ`); định danh mã nguồn (class, API route, bảng DB, biến TS/C#) dùng tiếng Anh nhất quán.
- Không lưu mật khẩu plaintext, không commit mật khẩu DB thật hay secret keys vào Git (dùng `appsettings.Development.json.example` + `dotnet user-secrets` / `.env.local`).
- Mọi endpoint quản trị đều bắt buộc `[Authorize(Roles = ...)]` ở server; không bao giờ tin đơn giá, giảm giá, tổng tiền hay `CustomerId` từ client.
- Mọi câu lệnh SQL nguyên tử (`Products`, `Vouchers`) truyền `@now = DateTime.UtcNow` từ C# (không dùng hàm đặc thù `GETUTCDATE()`) để tương thích cả SQL Server production lẫn SQLite in-memory integration tests.
- Mọi dữ liệu hiển thị (KPI, biểu đồ, khuyến mãi, trạng thái đơn, tồn kho) phải lấy 100% từ DB thật — tuyệt đối không hardcode số liệu giả.
- Nhánh triển khai là nhánh mới `revamp-v2`; giữ nguyên toàn bộ mã nguồn cũ trên nhánh `master` (lưu ý bảo toàn các file ảnh mẫu từ `wwwroot/images/uploads/` trước khi dọn thư mục cũ trên `revamp-v2`).

## Review Focus

1. **Race condition tồn kho & voucher:** Hai yêu cầu Checkout/POS đồng thời đặt mua số lượng vượt tồn kho còn lại hoặc giành lượt dùng cuối cùng của Voucher → chỉ 1 yêu cầu thành công, yêu cầu còn lại nhận `409 Conflict`, `StockQuantity` không bao giờ âm và `UsedCount <= UsageLimit` (kiểm chứng ở Task 6).
2. **Giả mạo payload từ client (Price / IDOR / Path Traversal):** Client gửi `UnitPrice = 1`, `CustomerId` của người khác, hoặc upload file `.svg`/`.exe` hay yêu cầu xóa ảnh `../../appsettings.json` → server luôn lấy giá từ DB, lấy `UserId` từ JWT claim, từ chối file sai magic bytes và chỉ xóa file theo tên lưu trong DB (kiểm chứng ở Task 3, Task 4, Task 6).
3. **Callback thanh toán VNPay bị giả mạo / gọi lặp & đơn chờ thanh toán hết hạn:** VNPay return/IPN sai chữ ký HMAC-SHA512 bị từ chối `400`; gọi IPN lặp lại 2 lần trên cùng đơn chỉ xác nhận 1 lần (idempotent); đơn `VietQR`/`VNPay` quá `PaymentExpiresAt` tự động bị hủy kèm hoàn kho & hoàn lượt voucher (kiểm chứng ở Task 6, Task 7).
4. **Rò rỉ dữ liệu nhạy cảm theo vai trò (`Cashier` / `Customer`):** `Cashier` gọi Dashboard, Sản phẩm hoặc Đơn hàng không bao giờ thấy `CostPrice`, `CostPriceSnapshot`, `GrossProfit`; `Customer` gọi bất kỳ route `/api/v1/admin/*` hay `/api/v1/pos/*` nhận `403 Forbidden` (kiểm chứng ở Task 3, Task 4, Task 8).
5. **Thao tác lặp & xóa dữ liệu đang được tham chiếu:** Gọi xác nhận nhập kho `POST /api/v1/purchase-orders/{id}/receive` 2 lần trả `409 Conflict` (không cộng đôi tồn kho); xóa `Product`/`Supplier`/`Voucher` đang có đơn hàng thực hiện soft-delete an toàn thay vì crash lỗi 500 khóa ngoại (kiểm chứng ở Task 4, Task 5, Task 8).

---

## File Structure Overview

- `backend/ShopGiaiKhat.sln`
- `backend/src/ShopGiaiKhat.Api/` — API chính (Common, Configurations, Data, DTOs, Services, Helpers, Middleware, Controllers)
- `backend/tests/ShopGiaiKhat.Tests/` — Unit & Integration tests (xUnit + `CustomWebApplicationFactory` chạy SQLite in-memory)
- `frontend/` — Next.js 15 App Router (Storefront `(storefront)/`, Admin & POS `admin/`, shared `components/`, `lib/`, `stores/`, `types/`)
- `docs/specs/` & `docs/plans/` — Tài liệu thiết kế và kế hoạch triển khai

---

### Task 1: Khởi tạo Monorepo sạch trên nhánh `revamp-v2` & Scaffolding Backend

**Review:** per-task — destructive operation (dọn thư mục dự án cũ trên nhánh mới `revamp-v2`, di chuyển ảnh sản phẩm mẫu)

**Files:**
- Create: `.gitignore`
- Create: `backend/ShopGiaiKhat.sln`
- Create: `backend/src/ShopGiaiKhat.Api/ShopGiaiKhat.Api.csproj`
- Create: `backend/src/ShopGiaiKhat.Api/Program.cs`
- Create: `backend/src/ShopGiaiKhat.Api/appsettings.json`
- Create: `backend/src/ShopGiaiKhat.Api/appsettings.Development.json.example`
- Create: `backend/src/ShopGiaiKhat.Api/Common/ApiResponse.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Common/PagedResult.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Common/AppExceptions.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Middleware/GlobalExceptionMiddleware.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/HealthController.cs`
- Create: `backend/tests/ShopGiaiKhat.Tests/ShopGiaiKhat.Tests.csproj`
- Create: `backend/tests/ShopGiaiKhat.Tests/HealthEndpointTests.cs`
- Preserve/Copy: ảnh từ `Hung_Tran_Ngoc_66131218_Web_QLBH/.../wwwroot/images/uploads/*` → `backend/src/ShopGiaiKhat.Api/wwwroot/uploads/products/` (trước khi xóa thư mục legacy trên nhánh `revamp-v2`).

**Interfaces:**
- Produces:
  - `ApiResponse<T>` (`Success`, `Message`, `Data`, `Errors`)
  - `PagedResult<T>` (`Items`, `TotalCount`, `Page`, `PageSize`, `TotalPages`)
  - `NotFoundException`, `ConflictException`, `BusinessRuleException`, `ForbiddenException`
  - `GET /api/v1/health` → `200 OK` `{ "status": "ok" }`
  - `public partial class Program {}` (cho `WebApplicationFactory<Program>`)

- [ ] **Step 1: Tạo nhánh `revamp-v2`, sao lưu ảnh mẫu và dọn thư mục legacy trên nhánh mới**
  Copy ảnh `.jpg/.png` hiện có từ `Hung_Tran_Ngoc_66131218_Web_QLBH/Hung_Tran_Ngoc_66131218_Web_QLBH/Hung_Tran_Ngoc_66131218_Web_QLBH/wwwroot/images/uploads/` vào `backend/src/ShopGiaiKhat.Api/wwwroot/uploads/products/`. Xóa thư mục `Hung_Tran_Ngoc_66131218_Web_QLBH/`, `database/`, `.vs/` trên nhánh `revamp-v2` (nhánh `master` vẫn giữ nguyên). Tạo `.gitignore` chuẩn cho `.NET`, `Node/Next.js`, `.vs/`, `bin/`, `obj/`, `appsettings.Development.json`, `.env.local`.
- [ ] **Step 2: Khởi tạo solution & project `.NET 8.0` và cài đặt gói NuGet chuẩn `8.0.x`**
  Run: `dotnet new sln -n ShopGiaiKhat -o backend` + tạo `ShopGiaiKhat.Api` (`net8.0`) và `ShopGiaiKhat.Tests` (`xunit`, `net8.0`). Cài: `Microsoft.EntityFrameworkCore.SqlServer` `8.0.11`, `Microsoft.EntityFrameworkCore.Sqlite` `8.0.11`, `Microsoft.EntityFrameworkCore.Tools` `8.0.11`, `Microsoft.AspNetCore.Authentication.JwtBearer` `8.0.11`, `BCrypt.Net-Next`, `QuestPDF`, `ClosedXML`, `Swashbuckle.AspNetCore`; và trong test project: `Microsoft.AspNetCore.Mvc.Testing` `8.0.11`, `FluentAssertions`.
- [ ] **Step 3: Viết test thất bại `HealthEndpointTests.cs`**
  Kiểm tra `GET /api/v1/health` trả `200 OK` với JSON `status == "ok"` và request gây `NotFoundException` được `GlobalExceptionMiddleware` chuyển thành RFC 7807 `404` JSON chuẩn.
- [ ] **Step 4: Chạy test xác nhận FAIL**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: FAIL (chưa có `HealthController` / `GlobalExceptionMiddleware`).
- [ ] **Step 5: Triển khai `ApiResponse`, `PagedResult`, `AppExceptions`, `GlobalExceptionMiddleware`, `HealthController`, `Program.cs`**
  Đảm bảo `appsettings.json` không chứa password thật; cấu hình `appsettings.Development.json.example` mẫu rõ ràng.
- [ ] **Step 6: Chạy test xác nhận PASS & Commit**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: PASS (all tests green). Commit trên `revamp-v2`.

---

### Task 2: EF Core 8 Entities, Fluent Configurations, Initial Migration & Seeder

**Review:** per-task — data migration

**Files:**
- Create: `backend/src/ShopGiaiKhat.Api/Data/Entities/*.cs` (16 entities theo §6 của Spec: `Province`, `Ward`, `Country`, `ProductGroup`, `Category`, `Brand`, `Unit`, `Product`, `User`, `RefreshToken`, `Supplier`, `Voucher`, `SalesOrder`, `SalesOrderItem`, `PurchaseOrder`, `PurchaseOrderItem`, `InventoryTransaction` + enums `UserRole`, `ProductStatus`, `DiscountType`, `SalesChannel`, `PaymentMethod`, `PaymentStatus`, `OrderStatus`, `PurchaseOrderStatus`, `InventoryReason`)
- Create: `backend/src/ShopGiaiKhat.Api/Data/Configurations/*.cs` (`IEntityTypeConfiguration<T>` cho toàn bộ bảng, khóa ngoại `Restrict`, index, decimal(18,0), `RowVersion`, unique constraints)
- Create: `backend/src/ShopGiaiKhat.Api/Data/AppDbContext.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Data/Migrations/*_InitialCreate.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Data/Seed/DbSeeder.cs`
- Create: `backend/tests/ShopGiaiKhat.Tests/Fixtures/CustomWebApplicationFactory.cs`
- Create: `backend/tests/ShopGiaiKhat.Tests/Data/DbSeederTests.cs`

**Interfaces:**
- Produces:
  - `AppDbContext` với 17 `DbSet<T>` và Global Query Filter `!e.IsDeleted` cho `Product`, `User`, `Supplier`, `Voucher`.
  - `DbSeeder.SeedAsync(AppDbContext db)` (idempotent — chạy 2 lần không tạo bản ghi trùng). Dữ liệu seed gồm: 10 Tỉnh + 35+ Xã, 7 Quốc gia, 7 Hãng SX, 7 Nhóm SP, 10 Loại SP, 7 Đơn vị tính, 12+ Sản phẩm đồ uống Shop Giải Khát có giá/giá sale/giá vốn/tồn kho/ảnh thật, 4 tài khoản mẫu (`admin` / `Admin@123`, `thungan1` / `Staff@123`, `kho1` / `Staff@123`, `khach1` / `Customer@123` đều hash BCrypt), 3 Nhà cung cấp, 3 Voucher (`TET2026`, `GIAM15K`, `FREESHIP`), và 15+ đơn bán lịch sử trải đều các tháng gần đây để Dashboard có dữ liệu thật ngay khi chạy.
  - `CustomWebApplicationFactory` (dùng SQLite in-memory giữ kết nối mở xuyên suốt mỗi test class, hỗ trợ `EnsureCreated()` + `DbSeeder.SeedAsync`).

- [ ] **Step 1: Viết test thất bại `DbSeederTests.cs`**
  Verify: (1) `DbSeeder.SeedAsync` tạo đủ sản phẩm, người dùng (mật khẩu là BCrypt hash `$2...`, không phải plaintext), voucher và đơn hàng lịch sử; (2) Gọi `SeedAsync` lần 2 không nhân đôi bản ghi; (3) Soft-deleted `Product` bị ẩn khỏi query mặc định nhưng vẫn đọc được qua `IgnoreQueryFilters()`.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `dotnet test backend/ShopGiaiKhat.sln --filter DbSeederTests` → Expected: FAIL.
- [ ] **Step 3: Tạo 17 Entities, Fluent Configurations, `AppDbContext`, `DbSeeder` và `CustomWebApplicationFactory`**
  Tất cả FK dùng `DeleteBehavior.Restrict` để tránh cascade delete phá hủy lịch sử hóa đơn.
- [ ] **Step 4: Sinh EF Core 8 Migration `InitialCreate` cho SQL Server**
  Run: `dotnet ef migrations add InitialCreate --project backend/src/ShopGiaiKhat.Api --output-dir Data/Migrations`
- [ ] **Step 5: Chạy test xác nhận PASS & Commit**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: PASS. Commit.

---

### Task 3: Authentication, JWT + RefreshToken (HttpOnly Cookie), RBAC & Profile API

**Review:** per-task — security & authentication

**Files:**
- Create: `backend/src/ShopGiaiKhat.Api/Configurations/JwtSettings.cs`
- Create: `backend/src/ShopGiaiKhat.Api/DTOs/Auth/AuthDtos.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Auth/IAuthService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Auth/AuthService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/AuthController.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/UsersController.cs` (Admin quản lý Nhân viên & Khách hàng)
- Create: `backend/tests/ShopGiaiKhat.Tests/Auth/AuthAndRbacTests.cs`

**Interfaces:**
- Consumes: `AppDbContext`, `User`, `RefreshToken`, `ApiResponse<T>`
- Produces:
  - `POST /api/v1/auth/register` (tạo tài khoản `Customer`, hash BCrypt, reject trùng `Username`)
  - `POST /api/v1/auth/login` (set `access_token` + `refresh_token` HttpOnly `SameSite=Lax` cookies, trả `UserProfileDto` không có `PasswordHash`)
  - `POST /api/v1/auth/refresh` (xoay vòng refresh token — thu hồi token cũ, phát cặp mới)
  - `POST /api/v1/auth/logout` (revoke refresh token trong DB + xóa cookies)
  - `GET /api/v1/auth/me`, `PUT /api/v1/auth/profile` (lấy `UserId` từ JWT claim `NameIdentifier`, bỏ qua mọi `Id`/`Role` gửi lên), `PUT /api/v1/auth/change-password`
  - `GET/POST/PUT/DELETE /api/v1/admin/staff`, `GET /api/v1/admin/customers` (`[Authorize(Roles = "Admin")]` cho staff, `Admin,Cashier` cho xem customers)

- [ ] **Step 1: Viết test thất bại `AuthAndRbacTests.cs`**
  Cover: (1) Register + Login trả cookie `HttpOnly` và không rò `PasswordHash`; (2) Refresh xoay vòng thành công và từ chối tái sử dụng token cũ; (3) **Review Focus #2 (IDOR):** `Customer A` gọi `PUT /api/v1/auth/profile` chỉ cập nhật được chính `Customer A`, không sửa được `Customer B` hay nâng `Role` thành `Admin`; (4) **Review Focus #4 (RBAC):** Request chưa đăng nhập vào `/api/v1/admin/staff` nhận `401`; `Customer` hoặc `Cashier` gọi `/api/v1/admin/staff` nhận `403`.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `dotnet test backend/ShopGiaiKhat.sln --filter AuthAndRbacTests` → Expected: FAIL.
- [ ] **Step 3: Triển khai `JwtSettings`, `AuthService`, `AuthController`, `UsersController` và đăng ký JWT Cookie extractor trong `Program.cs`**
  Cấu hình `JwtBearerEvents.OnMessageReceived` đọc token từ cookie `access_token` nếu không có header `Authorization: Bearer ...`.
- [ ] **Step 4: Chạy test xác nhận PASS & Commit**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: PASS. Commit.

---

### Task 4: Geography, Master Catalog & Products API + Safe Image Upload

**Review:** per-task — security (file upload validation & path traversal prevention)

**Files:**
- Create: `backend/src/ShopGiaiKhat.Api/Helpers/SafeFileStorage.cs`
- Create: `backend/src/ShopGiaiKhat.Api/DTOs/Catalog/CatalogDtos.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Catalog/IProductService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Catalog/ProductService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/GeographyController.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/CatalogController.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/ProductsController.cs`
- Create: `backend/tests/ShopGiaiKhat.Tests/Catalog/ProductsAndUploadTests.cs`

**Interfaces:**
- Consumes: `AppDbContext`, Auth RBAC (`Admin`, `Warehouse`, `Cashier`)
- Produces:
  - `GET /api/v1/geography/provinces`, `GET /api/v1/geography/provinces/{id}/wards`
  - `GET/POST/PUT/DELETE /api/v1/catalog/{groups|categories|brands|units|suppliers}` (GET public trừ suppliers chỉ `Admin,Warehouse`; ghi chỉ `Admin,Warehouse`)
  - `GET /api/v1/products` (hỗ trợ `search`, `groupId`, `categoryId`, `brandId`, `minPrice`, `maxPrice`, `onSaleOnly`, `inStockOnly`, `sort=newest|price_asc|price_desc|best_selling`, `page`, `pageSize`; **ẩn `CostPrice`** với `Public`/`Customer`/`Cashier`, chỉ trả `ProductAdminDto` có `CostPrice` cho `Admin`/`Warehouse`)
  - `GET /api/v1/products/{slug}` (kèm 4 sản phẩm liên quan cùng `CategoryId`)
  - `POST /api/v1/products`, `PUT /api/v1/products/{id}`, `DELETE /api/v1/products/{id}` (soft delete), `POST /api/v1/products/{id}/image` (upload an toàn: whitelist `.jpg/.jpeg/.png/.webp`, max 5MB, kiểm tra magic bytes, xóa ảnh cũ bằng `Path.GetFileName(product.ImageUrl)` lấy từ DB).

- [ ] **Step 1: Viết test thất bại `ProductsAndUploadTests.cs`**
  Cover: (1) Lọc theo `groupId`, `brandId`, `minPrice..maxPrice`, `onSaleOnly`, phân trang & sắp xếp; (2) **Review Focus #2 (Upload/Path Traversal):** Upload file `.svg`/`.exe` hoặc giả đuôi `.jpg` nhưng nội dung text trả `400 BadRequest`; upload PNG hợp lệ thành công và lưu GUID trong `wwwroot/uploads/products/`; (3) **Review Focus #4 (RBAC CostPrice):** `Public` và `Cashier` gọi `GET /api/v1/products` không nhận trường `costPrice`; `Admin`/`Warehouse` gọi `GET /api/v1/admin/products` nhận đủ `costPrice`; (4) **Review Focus #5 (Soft delete):** Xóa sản phẩm đang nằm trong `SalesOrderItems` thực hiện soft delete `204` thay vì lỗi 500.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `dotnet test backend/ShopGiaiKhat.sln --filter ProductsAndUploadTests` → Expected: FAIL.
- [ ] **Step 3: Triển khai `SafeFileStorage`, `ProductService`, `GeographyController`, `CatalogController`, `ProductsController`**
  Validate `SalePrice < UnitPrice` nếu có `SalePrice`; sinh `Slug` tự động không dấu & chống trùng.
- [ ] **Step 4: Chạy test xác nhận PASS & Commit**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: PASS. Commit.

---

### Task 5: Vouchers & Promotions API

**Files:**
- Create: `backend/src/ShopGiaiKhat.Api/DTOs/Vouchers/VoucherDtos.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Vouchers/IVoucherService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Vouchers/VoucherService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/VouchersController.cs`
- Create: `backend/tests/ShopGiaiKhat.Tests/Vouchers/VoucherServiceTests.cs`

**Interfaces:**
- Consumes: `AppDbContext`, `Voucher`, `SalesOrder`
- Produces:
  - `IVoucherService.ValidateAndCalculateAsync(string code, decimal subtotal, int? customerId, DateTime nowUtc)` → `VoucherCalculationResult(Voucher Voucher, decimal DiscountAmount)` (tính đúng `Percentage` có trần `MaxDiscountAmount` hoặc `FixedAmount`, chặn `DiscountAmount <= Subtotal`, kiểm tra `MinOrderAmount`, thời hạn, `UsageLimit`, `UsageLimitPerUser`).
  - `GET /api/v1/vouchers/active` (Public — liệt kê voucher đang chạy cho banner Storefront)
  - `POST /api/v1/vouchers/preview` (Public/Customer — xem trước mức giảm giá cho giỏ hàng)
  - `GET/POST/PUT/DELETE /api/v1/admin/vouchers` (`[Authorize(Roles = "Admin")]`, soft delete nếu đã dùng)

- [ ] **Step 1: Viết test thất bại `VoucherServiceTests.cs`**
  Cover: % có `MaxDiscountAmount`, FixedAmount vượt `Subtotal` bị chặn về `Subtotal`, đơn chưa đạt `MinOrderAmount` bị từ chối `400`, mã hết hạn / hết `UsageLimit` / vượt `UsageLimitPerUser` bị từ chối rõ lý do, xóa voucher đã dùng không lỗi 500.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `dotnet test backend/ShopGiaiKhat.sln --filter VoucherServiceTests` → Expected: FAIL.
- [ ] **Step 3: Triển khai `VoucherService` và `VouchersController`**
- [ ] **Step 4: Chạy test xác nhận PASS & Commit**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: PASS. Commit.

---

### Task 6: Atomic Sales Orders, Online Checkout, Cancellation, Refund & Auto-Expiration Worker

**Review:** per-task — concurrency & money

**Files:**
- Create: `backend/src/ShopGiaiKhat.Api/DTOs/Orders/OrderDtos.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Orders/ISalesOrderService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Orders/SalesOrderService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Orders/OrderExpirationBackgroundService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/OrdersController.cs`
- Create: `backend/tests/ShopGiaiKhat.Tests/Orders/SalesOrderTests.cs`

**Interfaces:**
- Consumes: `AppDbContext`, `IVoucherService`, `Product`, `SalesOrder`, `SalesOrderItem`, `InventoryTransaction`
- Produces:
  - `ISalesOrderService.CreateOnlineOrderAsync(int customerId, CreateOnlineOrderRequest req)`
  - `ISalesOrderService.CancelOrderAsync(int orderId, int actorUserId, UserRole actorRole, string reason)`
  - `ISalesOrderService.RefundOrderAsync(int orderId, int adminUserId, string reason)`
  - `ISalesOrderService.UpdateOrderStatusAsync(int orderId, OrderStatus nextStatus, int staffId)`
  - `ISalesOrderService.ExpireUnpaidOrdersAsync(DateTime nowUtc)` (được `OrderExpirationBackgroundService` gọi mỗi 60s)
  - Endpoints: `POST /api/v1/orders/checkout` (`Customer`), `GET /api/v1/orders/my`, `GET /api/v1/orders/{code}`, `POST /api/v1/orders/{id}/cancel`, `GET /api/v1/admin/orders` (`Admin,Cashier`), `PATCH /api/v1/admin/orders/{id}/status`, `POST /api/v1/admin/orders/{id}/confirm-payment` (`Admin,Cashier`), `POST /api/v1/admin/orders/{id}/refund` (`Admin`).

- [ ] **Step 1: Viết test thất bại `SalesOrderTests.cs`**
  Cover:
  1. Checkout online tính giá từ DB (bỏ qua mọi giá client), áp đúng phí ship (`>= 200.000đ` miễn phí, `< 200.000đ` là `20.000đ`), trừ `StockQuantity`, lưu `CostPriceSnapshot`, ghi `InventoryTransaction(OnlineSale)`, tăng `Voucher.UsedCount`.
  2. **Review Focus #1 (Concurrency):** Sản phẩm còn 5 lon, 2 request đồng thời mỗi request đặt 4 lon → đúng 1 đơn thành công (`StockQuantity == 1`), đơn kia trả `409 Conflict` và không tạo `SalesOrder` rác. Tương tự cho Voucher còn 1 lượt dùng cuối.
  3. **Review Focus #2 (IDOR):** `Customer A` không thể xem hay hủy đơn của `Customer B` (`403`).
  4. **Review Focus #3 (Expiration & Refund):** Đơn `VietQR`/`VNPay` quá `PaymentExpiresAt` gọi `ExpireUnpaidOrdersAsync` → chuyển `Cancelled`, hoàn đủ `StockQuantity`, giảm `Voucher.UsedCount`, ghi `OrderCancelRestock`. `Admin` gọi refund trên đơn `Paid` → `PaymentStatus = Refunded`, hoàn kho; `Cashier` gọi refund bị `403`.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `dotnet test backend/ShopGiaiKhat.sln --filter SalesOrderTests` → Expected: FAIL.
- [ ] **Step 3: Triển khai `SalesOrderService`, `OrderExpirationBackgroundService` (đăng ký `AddHostedService` trừ môi trường test nếu cần kiểm soát thủ công), và `OrdersController`**
  Thực hiện trừ kho & tăng lượt voucher bằng `ExecuteSqlInterpolatedAsync` trong `BeginTransactionAsync` với `@now = DateTime.UtcNow`.
- [ ] **Step 4: Chạy test xác nhận PASS & Commit**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: PASS. Commit.

---

### Task 7: VietQR, VNPay Sandbox/Mock Gateway & POS Checkout + QuestPDF Invoice API

**Review:** per-task — money & security (HMAC-SHA512 signature verification)

**Files:**
- Create: `backend/src/ShopGiaiKhat.Api/Configurations/PaymentSettings.cs` (`VietQrSettings`, `VnpaySettings`)
- Create: `backend/src/ShopGiaiKhat.Api/Helpers/VietQrHelper.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Helpers/VnpayHelper.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Helpers/PdfInvoiceGenerator.cs`
- Create: `backend/src/ShopGiaiKhat.Api/DTOs/Pos/PosDtos.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Payments/IPaymentService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Payments/PaymentService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Pos/IPosService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Pos/PosService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/PaymentsController.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/PosController.cs`
- Create: `backend/tests/ShopGiaiKhat.Tests/Payments/PaymentAndPosTests.cs`

**Interfaces:**
- Consumes: `ISalesOrderService`, `IVoucherService`, `AppDbContext`
- Produces:
  - `VietQrHelper.BuildQrUrl(string orderCode, decimal amount)` → URL `https://img.vietqr.io/image/...`
  - `VnpayHelper.CreatePaymentUrl(SalesOrder order, string clientIp)` & `VerifySignature(IQueryCollection query)` (HMAC-SHA512)
  - `GET /api/v1/payments/vietqr/{orderCode}`, `POST /api/v1/payments/vnpay-create/{orderCode}`, `GET /api/v1/payments/vnpay-return`, `GET /api/v1/payments/vnpay-ipn`, `POST /api/v1/payments/vnpay-mock-sign` (chỉ bật khi `UseMockGateway == true` trong Development)
  - `POST /api/v1/pos/checkout` (`[Authorize(Roles = "Admin,Cashier")]` — tạo đơn `Channel=POS`, `OrderStatus=Completed`, `PaymentStatus=Paid`, `ShippingFee=0`, kiểm tra `CashReceived >= TotalAmount`, trả `ChangeAmount`, trừ kho nguyên tử, ghi `PosSale`)
  - `GET /api/v1/orders/{id}/invoice-pdf` (`Admin,Cashier` hoặc chủ đơn `Customer`) → `application/pdf` tạo bởi **QuestPDF** (kích thước A5/80mm, đầy đủ thông tin Shop Giải Khát, tiếng Việt chuẩn).

- [ ] **Step 1: Viết test thất bại `PaymentAndPosTests.cs`**
  Cover: (1) `VnpayHelper` ký & xác thực HMAC-SHA512 chuẩn; **Review Focus #3:** sửa 1 ký tự tham số hoặc sai `vnp_Amount` bị từ chối `400`; gọi `vnpay-ipn` hợp lệ 2 lần là idempotent (không cộng/trừ kép); callback thất bại (`vnp_ResponseCode != "00"`) chuyển `PaymentStatus=Failed`, `OrderStatus=Cancelled` và hoàn kho; (2) `POS checkout` với `CashReceived < TotalAmount` trả `400`; hợp lệ trả `201` với `ChangeAmount` đúng và trừ kho; (3) `GET /api/v1/orders/{id}/invoice-pdf` trả `application/pdf` có header `%PDF-` và kích thước > 1KB.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `dotnet test backend/ShopGiaiKhat.sln --filter PaymentAndPosTests` → Expected: FAIL.
- [ ] **Step 3: Triển khai `VietQrHelper`, `VnpayHelper`, `PdfInvoiceGenerator` (QuestPDF Community license), `PaymentService`, `PosService`, `PaymentsController`, `PosController`**
- [ ] **Step 4: Chạy test xác nhận PASS & Commit**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: PASS. Commit.

---

### Task 8: Purchase Orders (Weighted Average Cost), Inventory Ledger & Real Analytics + Excel/PDF Export API

**Review:** per-task — concurrency & money

**Files:**
- Create: `backend/src/ShopGiaiKhat.Api/DTOs/Inventory/InventoryDtos.cs`
- Create: `backend/src/ShopGiaiKhat.Api/DTOs/Reports/ReportDtos.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Inventory/IPurchaseOrderService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Inventory/PurchaseOrderService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Reports/IReportService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Services/Reports/ReportService.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Helpers/ExcelReportExporter.cs` (ClosedXML)
- Create: `backend/src/ShopGiaiKhat.Api/Helpers/PdfReportExporter.cs` (QuestPDF)
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/PurchaseOrdersController.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/InventoryController.cs`
- Create: `backend/src/ShopGiaiKhat.Api/Controllers/ReportsController.cs`
- Create: `backend/tests/ShopGiaiKhat.Tests/Inventory/PurchaseAndReportTests.cs`

**Interfaces:**
- Consumes: `AppDbContext`, `PurchaseOrder`, `Product`, `InventoryTransaction`, `SalesOrder`
- Produces:
  - `GET/POST /api/v1/purchase-orders`, `GET /api/v1/purchase-orders/{id}`, `POST /api/v1/purchase-orders/{id}/receive`, `POST /api/v1/purchase-orders/{id}/cancel` (`[Authorize(Roles = "Admin,Warehouse")]`)
  - `GET /api/v1/inventory/transactions`, `GET /api/v1/inventory/low-stock`, `POST /api/v1/inventory/adjust` (`[Authorize(Roles = "Admin,Warehouse")]`, bắt buộc lý do, chặn tồn âm)
  - `GET /api/v1/reports/dashboard?from=&to=&groupBy=day|month` (`[Authorize(Roles = "Admin,Cashier")]` — tính từ `OrderStatus == Completed` theo `CompletedAt`; với `Cashier` các trường `TotalCost`, `GrossProfit`, `ProfitMarginPercent` luôn `null`)
  - `GET /api/v1/reports/export/excel?from=&to=` & `GET /api/v1/reports/export/pdf?from=&to=` (`[Authorize(Roles = "Admin")]`)

- [ ] **Step 1: Viết test thất bại `PurchaseAndReportTests.cs`**
  Cover:
  1. Tạo PO gồm 2 sản phẩm → gọi `POST /receive` → `StockQuantity` tăng đúng, `CostPrice` cập nhật đúng công thức bình quân gia quyền `((oldStock*oldCost)+(importQty*importPrice))/(oldStock+importQty)`, sinh `InventoryTransaction(PurchaseImport)`.
  2. **Review Focus #5 (Idempotent receive):** Gọi `POST /receive` lần 2 trên cùng PO trả `409 Conflict`, tồn kho không đổi.
  3. **Review Focus #4 (Report accuracy & RBAC):** Đơn `Cancelled`/`Pending` không được tính vào doanh thu; `Admin` nhận đủ `TotalRevenue`, `TotalCost`, `GrossProfit`; `Cashier` nhận `TotalRevenue` nhưng `TotalCost == null && GrossProfit == null`; `Cashier` gọi `/export/excel` nhận `403`.
  4. `Admin` gọi `/export/excel` trả `.xlsx` hợp lệ (đọc được bằng `XLWorkbook` với 3 sheet) và `/export/pdf` trả `%PDF-`.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `dotnet test backend/ShopGiaiKhat.sln --filter PurchaseAndReportTests` → Expected: FAIL.
- [ ] **Step 3: Triển khai `PurchaseOrderService`, `ReportService`, `ExcelReportExporter`, `PdfReportExporter`, và 3 Controllers**
- [ ] **Step 4: Chạy toàn bộ test suite Backend xác nhận PASS & Commit**
  Run: `dotnet test backend/ShopGiaiKhat.sln` → Expected: PASS (100% green). Commit.

---

### Task 9: Khởi tạo Frontend Next.js 15, Same-Origin Proxy, Design System & State Stores

**Files:**
- Create: `frontend/package.json`, `frontend/next.config.ts` (rewrites `/api/v1/:path*` & `/uploads/:path*` → `process.env.BACKEND_INTERNAL_URL ?? 'http://localhost:5000'`)
- Create: `frontend/src/app/layout.tsx` (font `Be Vietnam Pro`, `QueryClientProvider`, `Toaster` Sonner, tiếng Việt `lang="vi"`)
- Create: `frontend/src/app/globals.css` (Tailwind v4 + CSS tokens theme Shop Giải Khát: Primary Teal `#0D9488`, Accent Citrus `#F97316`, Slate `#0F172A`, Surface `#F8FAFC`)
- Create: `frontend/src/components/ui/*` (shadcn/ui primitives: Button, Input, Card, Badge, Dialog, Sheet, Table, Tabs, Select, DropdownMenu, Skeleton, Separator)
- Create: `frontend/src/types/api.ts` (TypeScript types khớp 1-1 DTO Backend)
- Create: `frontend/src/lib/api-client.ts` (fetch wrapper gửi `credentials: 'include'`, tự động gọi `/api/v1/auth/refresh` khi gặp `401` 1 lần rồi retry request)
- Create: `frontend/src/lib/format.ts` (`formatVnd`, `formatDateTime`, `calcDiscountPercent`)
- Create: `frontend/src/stores/cart-store.ts` (Zustand + persist `localStorage`, giới hạn số lượng theo tồn kho)
- Create: `frontend/src/stores/auth-store.ts` (Zustand trạng thái user hiện tại đồng bộ từ `/api/v1/auth/me`)
- Create: `frontend/src/lib/__tests__/format-and-cart.test.ts` (Vitest unit tests)

**Interfaces:**
- Consumes: Backend `/api/v1/auth/me`, `/api/v1/auth/refresh`
- Produces: `apiClient`, `formatVnd(amount: number): string`, `useCartStore`, `useAuthStore`, toàn bộ `types/api.ts` và `components/ui/*`.

- [ ] **Step 1: Khởi tạo project Next.js 15 App Router + TypeScript + Tailwind + shadcn/ui + dependencies (`@tanstack/react-query`, `zustand`, `react-hook-form`, `zod`, `@hookform/resolvers`, `lucide-react`, `recharts`, `sonner`, `vitest`)**
- [ ] **Step 2: Viết unit test thất bại `format-and-cart.test.ts`**
  Verify `formatVnd(10500)` → `"10.500 đ"`, `calcDiscountPercent(12000, 9600)` → `20`, và `useCartStore` (`addItem`, `updateQuantity`, không vượt `maxStock`, xóa khi về 0, tính `subtotal`).
- [ ] **Step 3: Chạy test xác nhận FAIL**
  Run: `cd frontend && npm test` → Expected: FAIL.
- [ ] **Step 4: Triển khai `next.config.ts`, theme `globals.css`, `layout.tsx`, `types/api.ts`, `api-client.ts`, `format.ts`, `cart-store.ts`, `auth-store.ts` và các UI primitives**
- [ ] **Step 5: Chạy test & typecheck xác nhận PASS & Commit**
  Run: `cd frontend && npm test && npx tsc --noEmit` → Expected: PASS. Commit.

---

### Task 10: Customer Storefront — Trang chủ, Danh mục Sản phẩm, Chi tiết & Cart Drawer

**Files:**
- Create: `frontend/src/app/(storefront)/layout.tsx`
- Create: `frontend/src/components/storefront/Navbar.tsx` (logo Shop Giải Khát, live search debounce + gợi ý sản phẩm, menu nhóm đồ uống, nút mở Cart Drawer có badge, dropdown tài khoản + nút vào `/admin` nếu là nhân viên, responsive mobile menu)
- Create: `frontend/src/components/storefront/Footer.tsx`
- Create: `frontend/src/components/storefront/CartDrawer.tsx` (Sheet trượt từ phải: tăng/giảm số lượng tức thì không reload, xóa món, thanh tiến trình miễn phí ship `200.000 đ`, nút đi tới `/checkout`)
- Create: `frontend/src/components/storefront/ProductCard.tsx` (hiển thị badge % giảm giá & giá gạch ngang **chỉ khi `salePrice < unitPrice` thật**, pill hết hàng/còn hàng, nút "+ Thêm vào giỏ" kèm Sonner toast)
- Create: `frontend/src/app/(storefront)/page.tsx` (Hero Banner Shop Giải Khát, truy cập nhanh theo Nhóm SP, khối Ưu đãi & Voucher thật có nút sao chép mã, Sản phẩm nổi bật/bán chạy)
- Create: `frontend/src/app/(storefront)/products/page.tsx` (bộ lọc Nhóm/Loại/Hãng/Khoảng giá/Đang giảm giá/Còn hàng, sắp xếp, phân trang đồng bộ URL query params)
- Create: `frontend/src/app/(storefront)/products/[slug]/page.tsx` (ảnh lớn, Hãng, Xuất xứ, ĐVT, SKU, tồn kho thực tế, chọn số lượng, Thêm vào giỏ / Mua ngay, 4 sản phẩm liên quan)

**Interfaces:**
- Consumes: `GET /api/v1/products`, `GET /api/v1/products/{slug}`, `GET /api/v1/catalog/{groups|categories|brands}`, `GET /api/v1/vouchers/active`, `useCartStore`, `useAuthStore`
- Produces: Trọn bộ giao diện duyệt & mua hàng Storefront tại `/`, `/products`, `/products/[slug]`.

- [ ] **Step 1: Viết component test (Vitest) cho `ProductCard` & logic miễn phí ship `CartDrawer`**
  Verify: sản phẩm không có `salePrice` tuyệt đối không render badge `-X%` hay giá gạch ngang; sản phẩm `stockQuantity === 0` disable nút thêm vào giỏ và hiện "Hết hàng".
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `cd frontend && npm test` → Expected: FAIL.
- [ ] **Step 3: Triển khai Storefront Layout, `Navbar`, `Footer`, `CartDrawer`, `ProductCard`, Home (`/`), Catalog (`/products`), và Product Detail (`/products/[slug]`)**
- [ ] **Step 4: Chạy test + `npm run build` xác nhận PASS & Commit**
  Run: `cd frontend && npm test && npm run build` → Expected: PASS. Commit.

---

### Task 11: Customer Auth, Checkout (COD / VietQR / VNPay), My Orders & Profile

**Files:**
- Create: `frontend/src/app/(storefront)/login/page.tsx`
- Create: `frontend/src/app/(storefront)/register/page.tsx`
- Create: `frontend/src/app/(storefront)/checkout/page.tsx` (form React Hook Form + Zod, cascading dropdown Tỉnh → Xã từ `/api/v1/geography`, ô áp Voucher preview real-time, chọn COD / VietQR / VNPay, gọi `POST /api/v1/orders/checkout`)
- Create: `frontend/src/app/(storefront)/payments/vnpay-mock/page.tsx` (trang giả lập VNPay Dev có 2 nút "Thanh toán thành công" / "Hủy giao dịch" gọi `/api/v1/payments/vnpay-mock-sign` rồi redirect về `vnpay-return`)
- Create: `frontend/src/app/(storefront)/orders/page.tsx` (lịch sử đơn hàng hiển thị đúng badge trạng thái thực tế + tổng tiền + kênh)
- Create: `frontend/src/app/(storefront)/orders/[code]/page.tsx` (chi tiết đơn hàng, hiển thị mã **VietQR động** + đồng hồ đếm ngược `PaymentExpiresAt` nếu chưa thanh toán, nút tải hóa đơn PDF, nút Hủy đơn có modal xác nhận khi đang `Pending`)
- Create: `frontend/src/app/(storefront)/profile/page.tsx` (cập nhật hồ sơ & đổi mật khẩu)

**Interfaces:**
- Consumes: Auth APIs, Geography APIs, `POST /api/v1/vouchers/preview`, `POST /api/v1/orders/checkout`, `GET /api/v1/payments/vietqr/{code}`, `POST /api/v1/payments/vnpay-create/{code}`, `GET /api/v1/orders/my`, `GET /api/v1/orders/{code}`, `POST /api/v1/orders/{id}/cancel`
- Produces: Trọn vẹn hành trình khách hàng từ đăng nhập → đặt hàng → thanh toán → theo dõi/hủy đơn.

- [ ] **Step 1: Viết test cho Checkout schema validation & trạng thái hiển thị đơn hàng**
  Verify Zod từ chối SĐT không hợp lệ, thiếu Tỉnh/Xã; hiển thị đúng nhãn tiếng Việt cho 6 `OrderStatus` và 4 `PaymentStatus`.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `cd frontend && npm test` → Expected: FAIL.
- [ ] **Step 3: Triển khai Login, Register, Checkout, Mock VNPay Dev page, My Orders, Order Detail (kèm VietQR + countdown) & Profile**
- [ ] **Step 4: Chạy test + `npm run build` xác nhận PASS & Commit**
  Run: `cd frontend && npm test && npm run build` → Expected: PASS. Commit.

---

### Task 12: Admin Layout (RBAC 8 mục), Dashboard Thật & Màn Hình POS Bán Tại Quầy

**Files:**
- Create: `frontend/src/stores/pos-store.ts` (Zustand giỏ POS độc lập với giỏ khách hàng, hỗ trợ nhiều tab hóa đơn tạm, áp voucher, tiền khách đưa & tiền thừa)
- Create: `frontend/src/app/admin/layout.tsx` (Sidebar 8 mục lọc đúng theo Role `Admin`/`Cashier`/`Warehouse`, guard redirect nếu là `Customer` hoặc chưa đăng nhập)
- Create: `frontend/src/components/admin/AdminSidebar.tsx`
- Create: `frontend/src/components/admin/RevenueChart.tsx` (Recharts biểu đồ Doanh thu & Lợi nhuận thật; ẩn đường Lợi nhuận nếu `grossProfit == null`)
- Create: `frontend/src/app/admin/page.tsx` (Dashboard: 4–5 KPI cards thật, bộ lọc `7 ngày / 30 ngày / 12 tháng`, `RevenueChart`, Top sản phẩm bán chạy, bảng Cảnh báo sắp hết hàng, Đơn mới nhất)
- Create: `frontend/src/app/admin/pos/page.tsx` (POS 2 cột tối ưu thao tác nhanh: trái tìm kiếm + lọc nhanh nhóm đồ uống + lưới thẻ sản phẩm bấm thêm ngay; phải giỏ POS, chọn khách hàng/khách lẻ, áp voucher, chọn Tiền mặt/VietQR, nút gợi ý mệnh giá `50k/100k/200k/500k`, bấm Thanh toán → mở modal hoàn tất kèm nút **In hóa đơn PDF** mở trực tiếp `/api/v1/orders/{id}/invoice-pdf`)

**Interfaces:**
- Consumes: `GET /api/v1/reports/dashboard`, `GET /api/v1/products`, `POST /api/v1/vouchers/preview`, `POST /api/v1/pos/checkout`, `GET /api/v1/orders/{id}/invoice-pdf`
- Produces: Admin shell, Real Dashboard, và POS Terminal hoàn chỉnh.

- [ ] **Step 1: Viết unit test cho `pos-store.ts`**
  Verify tính `subtotal`, `discountAmount`, `totalAmount`, `changeAmount = cashReceived - totalAmount`, và không cho thêm vượt `stockQuantity`.
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `cd frontend && npm test` → Expected: FAIL.
- [ ] **Step 3: Triển khai `pos-store.ts`, `AdminSidebar`, `admin/layout.tsx`, `RevenueChart`, Dashboard (`/admin`) và POS Terminal (`/admin/pos`)**
- [ ] **Step 4: Chạy test + `npm run build` xác nhận PASS & Commit**
  Run: `cd frontend && npm test && npm run build` → Expected: PASS. Commit.

---

### Task 13: Admin Quản Lý Đơn Bán Hợp Nhất, Sản Phẩm, Phiếu Nhập Kho & Nhật Ký Tồn Kho

**Files:**
- Create: `frontend/src/app/admin/orders/page.tsx` (bảng đơn hàng lọc theo `OrderStatus`, `Channel`, `PaymentStatus`, tìm theo mã/khách; Sheet/Dialog xem chi tiết đầy đủ món, cập nhật trạng thái đơn theo flow hợp lệ, nút "Xác nhận đã nhận tiền VietQR", nút "Hoàn tiền" chỉ hiện với `Admin`, nút "In hóa đơn PDF")
- Create: `frontend/src/app/admin/products/page.tsx` (bảng quản lý sản phẩm có lọc & tìm kiếm, Dialog Thêm/Sửa kèm preview upload ảnh, giá gốc/giá sale/giá vốn [ẩn giá vốn với `Cashier`], tồn kho & ngưỡng cảnh báo)
- Create: `frontend/src/app/admin/purchases/page.tsx` (danh sách phiếu nhập + màn hình/Dialog **tạo Phiếu nhập kèm nhiều dòng sản phẩm trên cùng 1 màn hình**, nút "Xác nhận nhập kho" tự cộng tồn & cập nhật giá vốn)
- Create: `frontend/src/app/admin/inventory/page.tsx` (2 tab: "Cảnh báo sắp hết hàng" + "Nhật ký biến động kho" kèm Dialog "Điều chỉnh kho thủ công" bắt buộc lý do)

**Interfaces:**
- Consumes: Admin Orders APIs, Products & Upload APIs, PurchaseOrders APIs, Inventory APIs
- Produces: Toàn bộ màn hình vận hành bán hàng & kho bãi hợp nhất (không tách rời Order và OrderItem).

- [ ] **Step 1: Viết unit test kiểm tra các chuyển đổi trạng thái đơn hợp lệ (`Pending → Confirmed → Packing → Shipping → Completed`, hủy khi `Pending/Confirmed`)**
- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `cd frontend && npm test` → Expected: FAIL.
- [ ] **Step 3: Triển khai `/admin/orders`, `/admin/products`, `/admin/purchases`, `/admin/inventory`**
- [ ] **Step 4: Chạy test + `npm run build` xác nhận PASS & Commit**
  Run: `cd frontend && npm test && npm run build` → Expected: PASS. Commit.

---

### Task 14: Admin Voucher, Danh Mục (Dạng Tab), Khách Hàng/Nhân Viên, Báo Cáo Xuất Excel/PDF & Kiểm Thử End-to-End

**Files:**
- Create: `frontend/src/app/admin/vouchers/page.tsx` (CRUD mã giảm giá, thanh tiến độ `UsedCount / UsageLimit`, toggle bật/tắt)
- Create: `frontend/src/app/admin/catalog/page.tsx` (1 trang gồm 5 Tabs: Nhóm SP, Loại SP, Hãng SX, Đơn vị tính, Nhà cung cấp — thay thế 10+ mục sidebar cũ)
- Create: `frontend/src/app/admin/customers/page.tsx` (danh sách khách hàng, tìm kiếm, xem lịch sử đơn)
- Create: `frontend/src/app/admin/staff/page.tsx` (`Admin` only — quản lý tài khoản nhân viên, đổi chức vụ `Admin`/`Cashier`/`Warehouse`, khóa/mở khóa tài khoản)
- Create: `frontend/src/app/admin/reports/page.tsx` (`Admin` only — chọn khoảng ngày tùy ý, biểu đồ Doanh thu & Lợi nhuận, bảng Top sản phẩm bán chạy, 2 nút tải trực tiếp **Xuất Excel (.xlsx)** và **Xuất Báo Cáo PDF**)
- Create: `README.md` (hướng dẫn chi tiết chạy SQL Server Migration, Seeder, Backend `.NET 8`, Frontend `Next.js 15`, tài khoản demo và cấu hình VietQR/VNPay).

**Interfaces:**
- Consumes: Vouchers APIs, Catalog APIs, Users APIs, Reports & Export APIs
- Produces: Hoàn thiện toàn bộ hệ thống Shop Giải Khát v2 sẵn sàng chạy thực tế & trình diễn portfolio.

- [ ] **Step 1: Triển khai `/admin/vouchers`, `/admin/catalog`, `/admin/customers`, `/admin/staff`, `/admin/reports` và `README.md`**
- [ ] **Step 2: Chạy toàn bộ bộ test & build xác minh cuối cùng**
  - Backend: `dotnet test backend/ShopGiaiKhat.sln` → 100% PASS.
  - Frontend: `cd frontend && npm test && npx tsc --noEmit && npm run build` → 0 errors.
- [ ] **Step 3: Smoke test End-to-End với trình duyệt thật (Backend + Frontend cùng chạy)**
  Kiểm chứng luồng thực tế: (1) Khách vào `/` tìm/lọc sản phẩm → thêm giỏ → áp Voucher `GIAM15K` → Checkout VietQR/Mock VNPay → xem đơn & tồn kho giảm; (2) `Cashier` vào `/admin/pos` bán nhanh 2 lon → in hóa đơn PDF → kiểm tra không thấy `CostPrice`/`GrossProfit`; (3) `Warehouse` tạo & xác nhận nhập kho → tồn kho tăng & `InventoryTransactions` ghi nhận; (4) `Admin` vào `/admin/reports` kiểm tra số liệu thật khớp đơn vừa bán & tải thành công file `.xlsx` và `.pdf`.
- [ ] **Step 4: Commit cuối cùng trên `revamp-v2`**
