# Shop Giải Khát v2 — Hệ thống Quản lý Bán hàng, Kho & POS

Phiên bản nâng cấp toàn diện từ nền tảng ASP.NET Core MVC cũ sang kiến trúc tách biệt hiện đại:

- **Backend:** ASP.NET Core 8.0 Web API + Entity Framework Core 8 + SQL Server + BCrypt + JWT/RefreshToken (`HttpOnly` Cookie) + QuestPDF + ClosedXML + Serilog + Swagger/OpenAPI.
- **Frontend:** Next.js 15 App Router + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + TanStack Query + Zustand + React Hook Form + Zod + Recharts.

## 1. Cấu trúc Monorepo

```text
.
├── backend/
│   ├── ShopGiaiKhat.sln
│   ├── src/ShopGiaiKhat.Api/       # ASP.NET Core 8 Web API + Migrations + Seeder + wwwroot/uploads
│   └── tests/ShopGiaiKhat.Tests/   # xUnit Integration & Unit Tests (SQLite in-memory)
├── frontend/
│   ├── src/app/(storefront)/       # Storefront khách hàng (/, /products, /checkout, /orders, /profile)
│   ├── src/app/admin/              # Admin & POS (/admin, /admin/pos, /admin/orders, /admin/products, /admin/purchases, /admin/inventory, /admin/vouchers, /admin/catalog, /admin/customers, /admin/staff, /admin/reports)
│   └── next.config.ts              # Same-Origin Proxy (/api/v1/* & /uploads/* -> Backend)
└── docs/
    ├── specs/                      # Tài liệu thiết kế hệ thống
    └── plans/                      # Kế hoạch triển khai chi tiết
```

## 2. Yêu cầu môi trường

- **.NET SDK 8.0+** (`dotnet --version`)
- **Node.js 20+** (khuyến nghị Node 22/24) & `npm`
- **SQL Server** (SQL Server Express / LocalDB / Docker SQL Server) cho môi trường chạy thật

## 3. Cấu hình & Chạy Backend (.NET 8)

### 3.1. Cấu hình `User Secrets` (không lưu mật khẩu/key thật trong Git)

```bash
cd backend/src/ShopGiaiKhat.Api

dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=(localdb)\\mssqllocaldb;Database=ShopGiaiKhatV2;Trusted_Connection=True;TrustServerCertificate=True;"
dotnet user-secrets set "Jwt:SecretKey" "ThayBangChuoiBiMatDaiItNhat32KyTuChoMoiTruongDev!"
```

### 3.2. Cấu hình VietQR & VNPay (tuỳ chọn trong `appsettings.Development.json` hoặc `user-secrets`)

```json
{
  "VietQr": {
    "BankId": "MB",
    "AccountNo": "0123456789",
    "AccountName": "SHOP GIAI KHAT",
    "Template": "compact2"
  },
  "Vnpay": {
    "UseMockGateway": true,
    "TmnCode": "DEMO_TMN",
    "HashSecret": "DEV_ONLY_VNPAY_SECRET_KEY_32_CHARS_MIN",
    "PaymentUrl": "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
    "ReturnUrl": "http://localhost:3000/api/v1/payments/vnpay-return",
    "FrontendReturnUrl": "/orders"
  }
}
```

> Lưu ý: `Vnpay:UseMockGateway = true` chỉ hoạt động khi `ASPNETCORE_ENVIRONMENT=Development`, cho phép kiểm thử toàn bộ luồng ký/xác thực `HMAC-SHA512` tại `/payments/vnpay-mock` mà không cần ngrok.

### 3.3. Chạy EF Core Migration & Khởi động API

```bash
# Từ thư mục gốc repo:
dotnet ef database update --project backend/src/ShopGiaiKhat.Api
dotnet run --project backend/src/ShopGiaiKhat.Api --urls http://localhost:5000
```

Khi khởi chạy ở môi trường `Development`, `DbSeeder` tự động nạp dữ liệu mẫu (idempotent): 6 tỉnh thành + phường xã, 22 sản phẩm giải khát có ảnh, 3 mã giảm giá, 4 tài khoản mẫu và 18 đơn hàng lịch sử.

- Swagger UI: `http://localhost:5000/swagger`
- Health check: `http://localhost:5000/health`

## 4. Cấu hình & Chạy Frontend (Next.js 15)

```bash
cd frontend
cp .env.example .env.local   # BACKEND_INTERNAL_URL=http://localhost:5000
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`. Mọi request `/api/v1/*` và `/uploads/*` được Next.js proxy cùng nguồn (Same-Origin) tới Backend để cookie `HttpOnly; SameSite=Lax` hoạt động ổn định.

## 5. Tài khoản Demo & Mã giảm giá (Seeder)

| Vai trò | Tên đăng nhập | Mật khẩu | Phạm vi truy cập |
|---|---|---|---|
| **Admin** | `admin` | `Admin@123` | Toàn quyền quản trị, lợi nhuận, hoàn tiền, xuất Excel/PDF, nhân viên |
| **Cashier (Thu ngân)** | `thungan1` | `Staff@123` | Tổng quan (ẩn giá vốn/lợi nhuận), POS bán tại quầy, Đơn bán, tra cứu SP/Khách hàng |
| **Warehouse (Thủ kho)** | `kho1` | `Staff@123` | Sản phẩm, Phiếu nhập hàng (giá vốn bình quân), Nhật ký kho & kiểm kê, Danh mục/NCC |
| **Customer (Khách hàng)** | `khach1` | `Customer@123` | Gian hàng, Giỏ hàng, Thanh toán COD/VietQR/VNPay, Theo dõi & Hủy đơn, Hồ sơ |

**Mã giảm giá mẫu:**
- `GIAM15K`: Giảm `15.000 đ` cho đơn từ `100.000 đ`
- `TET2026`: Giảm `10%` (tối đa `50.000 đ`) cho đơn từ `150.000 đ`
- `FREESHIP`: Hỗ trợ `20.000 đ` cho đơn từ `80.000 đ`

## 6. Kiểm thử tự động

```bash
# Backend xUnit integration & concurrency tests (chạy độc lập bằng SQLite in-memory)
dotnet test backend/ShopGiaiKhat.sln

# Frontend Vitest, TypeScript check & Production build
cd frontend
npm test
npx tsc --noEmit
npm run build
```
