# Design Spec: Nâng cấp toàn diện UI/UX & Hệ thống Hiệu ứng — Shop Giải Khát v2

**Ngày:** 2026-12-27
**Phong cách đã chọn:** Phong cách 1 — *Fresh Glass & Crisp Workspace*
**Phạm vi:** Toàn bộ `frontend/` (Design System & Motion Foundation, 10 trang Storefront, 11 trang Admin & POS). Backend API, database, và nghiệp vụ giữ nguyên không đổi.

---

## 1. Mục tiêu & Lý do (Intent & Why)

Hệ thống Shop Giải Khát v2 đã hoàn thiện toàn bộ nghiệp vụ, API và 21 trang giao diện cơ bản, nhưng trải nghiệm thị giác và tương tác hiện mới ở mức "đủ dùng":
- Giao diện phẳng, thiếu chiều sâu ánh sáng, hiệu ứng chuyển động gần như bằng không (Radix Dialog/Sheet/Dropdown bật mở tức thì không có transition, chưa có motion library, chưa có micro-interactions).
- Storefront chưa tạo được cảm giác "tươi mát – cao cấp – kích thích mua sắm" đặc trưng của cửa hàng đồ uống.
- Khu Admin & POS chưa có Sidebar thu gọn, chưa có Topbar đồng nhất (breadcrumb, phím tắt/lối tắt POS), và các trang quản lý CRUD có bố cục lặp lại, nặng cảm giác form/bảng thô.

Đợt nâng cấp này biến toàn bộ hệ thống thành một giao diện **đẹp mắt, gọn gàng, có chiều sâu và hiệu ứng mượt mà**, tạo sự tin cậy cho khách mua hàng và tăng tốc thao tác cho thu ngân/quản trị viên.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Design System & Motion Foundation thống nhất:** Bảng màu tươi sáng có chiều sâu (*Fresh Glass & Crisp Workspace*), hệ thống bóng đổ mềm, bề mặt kính mờ (`glass`), shimmer skeleton, keyframe animation cho mọi Radix overlay (`Dialog`, `Sheet`, `DropdownMenu`, `Select`), và bộ motion wrapper nhẹ dùng `motion/react` với `<MotionConfig reducedMotion="user">`.
2. **Storefront bắt mắt & chuyển đổi tốt (10 trang):**
   - Navbar kính mờ phản ứng theo cuộn trang, thanh tìm kiếm popup mượt, badge giỏ hàng bật nảy (`spring pop`) khi thêm sản phẩm.
   - Trang chủ Hero 2 cột (nội dung + cụm thẻ đồ uống nổi bật & voucher), nhóm đồ uống có màu nhận diện riêng từng danh mục, Voucher dạng cuống vé khuyết 2 bên, lưới sản phẩm xuất hiện tuần tự (stagger reveal).
   - `ProductCard` tinh tế hơn với nền ảnh dịu, hover lift + zoom mượt, nút thêm giỏ có phản hồi trạng thái tức thì (`✓ Đã thêm` trong 1.2s).
   - `CartDrawer` nâng cấp thị giác thanh tiến độ Freeship (200.000 đ) + hiệu ứng item mượt.
   - Nâng cấp thị giác đồng bộ cho Danh mục sản phẩm (`/products`), Chi tiết sản phẩm (`/products/[slug]`), Checkout (`/checkout`) với stepper trực quan & summary sticky, Đơn hàng (`/orders`, `/orders/[code]`) với timeline trạng thái rõ nét, VNPay Mock (`/payments/vnpay-mock`), Hồ sơ (`/profile`), và Đăng nhập/Đăng ký (`/login`, `/register`) bố cục 2 cột hiện đại.
3. **Admin & POS gọn đẹp & thao tác nhanh (11 trang):**
   - **Admin Shell nâng cấp:** Sidebar sáng tinh gọn có nút **thu gọn / mở rộng** (lưu trạng thái `localStorage`, desktop 256px ↔ 76px chỉ hiện icon + tooltip), thanh active highlight trượt mượt; thêm **Topbar** đồng nhất trên desktop/mobile gồm Breadcrumb tự động theo route, nút truy cập nhanh **Mở POS** (với Admin/Cashier), và cụm user badge gọn.
   - **Bộ component quản trị dùng chung (`components/admin/AdminPrimitives.tsx`):** `AdminPageHeader`, `AdminFilterBar`, `AdminKpiCard`, `AdminEmptyState`, `AdminTableSkeleton`, `AdminPagination` giúp đồng bộ visual và cắt giảm lặp code trên toàn bộ 9 trang quản lý.
   - **Dashboard (`/admin`):** KPI card có dải màu nhấn theo nhóm chỉ số, bộ lọc `7 ngày / 30 ngày / 12 tháng` với pill trượt mượt (`layoutId`), biểu đồ `RevenueChart` gradient tinh tế hơn, thẻ cảnh báo sắp hết hàng có thanh tiến độ mức tồn kho.
   - **POS (`/admin/pos`):** Hiển thị badge số lượng đang nằm trong hóa đơn ngay góc thẻ sản phẩm, phản hồi nhấn nhanh (`active:scale-[0.97]`), chuyển tab hóa đơn mượt, khu thanh toán & tính tiền thừa phân cấp thị giác rõ ràng, tự hưởng lợi diện tích rộng hơn khi thu gọn sidebar.
   - **Đồng bộ 9 trang quản lý còn lại:** `/admin/orders`, `/admin/products`, `/admin/purchases`, `/admin/inventory`, `/admin/vouchers`, `/admin/catalog`, `/admin/customers`, `/admin/staff`, `/admin/reports`.

### Non-Goals
- Không thay đổi Backend API, schema CSDL, hợp đồng DTO, hay luồng nghiệp vụ/RBAC.
- Không thêm Dark Mode toggle (tránh phân tán độ tương phản và lệch tông với Phong cách 1 đã chọn).
- Không thêm hiệu ứng 3D nặng (Three.js/WebGL) hay animation gây giật lag hoặc cản trở thao tác nhanh của thu ngân.

### Anti-Goals (Những điều tuyệt đối tránh)
- **Không chậm thao tác POS/Admin:** Mọi transition tương tác phải nhanh gọn (`150ms–260ms`, ease-out / snappy spring), không khóa click trong lúc chạy animation.
- **Không phá vỡ 45 bài test Vitest hiện có** hoặc làm sai các quy tắc nghiệp vụ hiển thị đã khóa:
  - `ProductCard` chỉ hiển thị badge `-X%` và giá gạch ngang `.line-through` khi `salePrice != null && salePrice < unitPrice`.
  - Giữ nguyên nhãn `"Còn ít"` (`1..10`), `"Hết hàng"` (`0`, disable nút), và accessible label `/Thêm vào giỏ/i` khi ở trạng thái mặc định.
  - Giữ nguyên các export của `CartDrawer` (`FREE_SHIPPING_THRESHOLD`, `STANDARD_SHIPPING_FEE`, `calcShippingProgress`) và `AdminSidebar` (`ADMIN_NAV_ITEMS`, `getVisibleAdminNav`).
  - Giữ nguyên RBAC: `Cashier` không thấy `CostPrice` / `GrossProfit` / tab Reports / nút Export; `Warehouse` redirect khỏi Dashboard sang `/admin/inventory`.
- **Không dùng fake stock, fake review, hoặc số liệu ảo** — mọi dữ liệu hiển thị (kể cả thẻ sản phẩm nổi bật ở Hero) đều lấy từ API thật.

---

## 3. Các phương án đã cân nhắc & Phương án được chọn

| Phương án | Mô tả | Đánh đổi | Trạng thái |
|---|---|---|---|
| **1. Fresh Glass & Crisp Workspace** | Storefront tươi mát kính mờ (ngọc lam `#0d9488` + emerald `#10b981` + điểm nhấn cam `#f97316` trên nền `#f9fbfb`), hiệu ứng motion tinh tế; Admin sáng tinh gọn kiểu Stripe/Linear, sidebar sáng viền mảnh có chế độ thu gọn + Topbar đồng nhất. | Cần kiểm soát độ tương phản và độ dài transition để vừa đẹp vừa nhanh. | **Đã chọn bởi người dùng** |
| **2. Vibrant Storefront + Dark Pro Admin** | Storefront màu sắc rực rỡ + Admin sidebar đen than (`slate-950`). | Tương phản cao hơn khi làm việc lâu. | Không chọn |
| **3. Warm Minimal Boutique** | Tối giản nền kem ấm, ít màu, hiệu ứng chậm. | Sang nhưng hơi trầm với nhóm đồ uống giải khát. | Không chọn |

### Các quyết định kỹ thuật tự chốt (Builder/Designer calls — người dùng có thể chỉnh nếu muốn)
1. **Thư viện chuyển động:** Cài `motion` (phiên bản v12 — gói chính thức mới nhất của Framer Motion, hỗ trợ React 19 + Next.js 15, import từ `motion/react`) kết hợp CSS keyframes trong `globals.css` cho Radix primitives (`data-[state=open/closed]`) và shimmer skeleton.
2. **Màu Sidebar Admin:** Chọn **Light Crisp Sidebar** (nền trắng tinh khôi với viền mảnh `slate-200/80`, mục active tô nền teal dịu `bg-teal-50/90 text-teal-800` + thanh indicator dọc trượt mượt) để ăn khớp 100% với tinh thần *Fresh Glass & Crisp Workspace* (Phong cách 1) và dễ đọc suốt ca làm việc.
3. **Font & Số liệu:** Giữ `Be Vietnam Pro` (đã tối ưu dấu tiếng Việt), bổ sung `tabular-nums` nhất quán cho toàn bộ giá tiền, KPI, bảng và POS để số không bị giật ngang khi thay đổi.
4. **Kiến trúc CSS & Tokens:** Giữ Tailwind CSS v4 (`@import "tailwindcss"; @theme inline`), mở rộng semantic tokens (`--surface-glass`, `--shadow-soft`, `--shadow-elevated`, `--ring-soft`) và các keyframe utility sạch trong `globals.css` (không cần plugin Tailwind ngoài).

---

## 4. Thiết kế chi tiết theo từng lớp

### 4.1. Design System, Tokens & Motion (`globals.css`, `providers.tsx`, `components/ui/*`, `components/motion/*`)

1. **`globals.css`:**
   - Nền tổng thể: `--background: #f8fafb` (mát dịu hơn `#f8fafc`), `--card: #ffffff`, `--border: #e5ecf0`.
   - Thêm utility classes / keyframes:
     - `@keyframes sgk-shimmer`: sóng ánh sáng trượt mượt cho `<Skeleton />`.
     - `@keyframes sgk-fade-in`, `sgk-fade-out`, `sgk-zoom-in`, `sgk-zoom-out`, `sgk-slide-in-right`, `sgk-slide-out-right`, `sgk-slide-in-left`, `sgk-slide-out-left`, `sgk-float`: phục vụ Radix `Dialog`, `Sheet`, `DropdownMenu`, `Select` (animation dựa trên `data-[state=open]` / `data-[state=closed]`) và hiệu ứng nổi nhẹ ở Hero.
     - `.glass-surface`: nền `rgba(255,255,255,0.82)` + `backdrop-filter: blur(14px)` + viền sáng `border-white/60`.
     - `.btn-shimmer`: hiệu ứng vệt sáng lướt nhẹ khi hover trên CTA chính.
     - Quy tắc `@media (prefers-reduced-motion: reduce)` vô hiệu hóa các keyframe CSS tự động.
2. **`components/providers.tsx`:**
   - Bọc cây ứng dụng trong `<MotionConfig reducedMotion="user">` từ `motion/react`.
   - Nâng cấp `<Toaster>` với kiểu dáng kính sáng gọn gàng (`toastOptions` bo góc `rounded-2xl`, shadow mềm).
3. **`components/motion/MotionPrimitives.tsx`:**
   - `FadeIn`: xuất hiện nhẹ nhàng (fade + translateY 12px, duration `0.32s`, `viewport={{ once: true, amount: 0.12 }}`).
   - `StaggerGrid` & `StaggerItem`: xuất hiện tuần tự cho lưới sản phẩm, KPI cards, danh mục (stagger `0.04s`, cap nhanh để không chờ lâu).
   - `PageTransition`: bọc nhẹ nội dung chuyển trang (fade + y `6px`, `0.22s`).
   - `AnimatedNumber`: hiển thị giá trị KPI/tổng tiền mượt (tôn trọng reduced-motion; khi ở môi trường test/SSR render giá trị cuối ngay lập tức để không làm flaky test).
4. **Nâng cấp `components/ui/*`:**
   - `button.tsx`: thêm tactile press `active:scale-[0.98]`, transition mượt `transition-all duration-150`, nâng bóng nhẹ cho `default` và `accent`.
   - `card.tsx`: bo góc tinh tế `rounded-2xl`, viền mảnh `border-slate-200/80`, shadow mềm chuẩn.
   - `skeleton.tsx`: đổi từ `animate-pulse` sang nền gradient shimmer mượt (`.skeleton-shimmer`).
   - `dialog.tsx`, `sheet.tsx`, `dropdown-menu.tsx`, `select.tsx`: gắn class animation cho `data-[state=open]` / `data-[state=closed]` để mở/đóng êm ái trên toàn bộ 21 trang.
   - `table.tsx`: tinh chỉnh padding gọn mắt hơn (`py-3 px-4`), header sáng sạch `bg-slate-50/90 text-slate-500`, row hover `hover:bg-teal-50/35`.
   - `input.tsx`, `textarea.tsx`, `tabs.tsx`, `badge.tsx`: tăng độ sắc nét focus ring (`focus-visible:ring-primary/25 focus-visible:border-primary`), pill tabs mượt hơn.

### 4.2. Storefront (10 trang + 4 component dùng chung)

1. **`Navbar.tsx`:**
   - Sticky glassmorphism (`glass-surface`) có state `scrolled` nhẹ (khi cuộn > 16px tăng đổ bóng và thu gọn padding nhẹ từ `h-16` xuống `h-14` mượt mà).
   - Giữ gọn bố cục: Logo (có hover tilt nhẹ), dropdown Danh mục, thanh tìm kiếm pill gọn với dropdown gợi ý có animation mở êm, nút Giỏ hàng có badge số lượng bật nảy (`key={totalCartItems}` spring scale) khi tăng số lượng, và menu tài khoản.
2. **`Footer.tsx`:**
   - Làm gọn, thoáng mắt với nền sáng tinh tế + dải phân cách mềm, liên kết rõ ràng, thông tin liên hệ & phương thức thanh toán gọn thành badge.
3. **`ProductCard.tsx`:**
   - Khung ảnh nền radial nhẹ (`bg-gradient-to-b from-slate-50 to-teal-50/30`), ảnh phóng mượt (`scale-105`) khi hover, card nổi nhẹ (`hover:-translate-y-1 hover:shadow-xl hover:shadow-teal-950/[0.06]`).
   - Nút **Thêm vào giỏ**: khi click, ngoài `addItem` & `toast.success`, chuyển sang trạng thái phản hồi ngắn (`justAdded` trong 1200ms) hiển thị icon `Check` + `"Đã thêm"` với màu emerald dịu (nhưng vẫn cho phép bấm tiếp nhanh và giữ đúng text `Thêm vào giỏ` ở trạng thái mặc định cho unit test).
4. **`CartDrawer.tsx`:**
   - Thanh tiến độ Freeship có chuyển màu gradient mượt từ teal sang emerald kèm hiệu ứng sáng nhẹ khi đạt mốc 200.000 đ.
   - Các dòng sản phẩm trong giỏ có bố cục gọn hơn, cụm tăng/giảm số lượng bo tròn tinh tế, hiệu ứng xóa/thêm mượt bằng `AnimatePresence`.
5. **Trang chủ (`(storefront)/page.tsx`):**
   - **Hero 2 cột Fresh Glass:** Nền mesh gradient sáng-ngọc lam-xanh sâu sang trọng kết hợp ảnh `banner.jpg` làm chiều sâu (khối bên trái: badge + headline sắc nét + 2 nút CTA với shimmer + 3 trust pill; khối bên phải trên `lg+`: 2–3 thẻ preview sản phẩm bán chạy thật từ API + thẻ ưu đãi nổi với hiệu ứng `float` chậm rãi và click đi thẳng tới sản phẩm).
   - **Nhóm đồ uống:** Dải card/pill gọn với màu icon riêng từng loại (Cà phê: amber, Trà: emerald, Tăng lực: orange, Nước suối: sky, Sữa: indigo, Nước ngọt: rose).
   - **Ưu đãi thật & Voucher dạng cuống vé (Ticket):** Thẻ Voucher thiết kế như cuống vé có 2 lỗ khuyết tròn 2 bên mép và đường đục lỗ nét đứt, bấm sao chép phản hồi ngay.
   - **Sản phẩm bán chạy & Trust strip:** Bọc bằng `StaggerGrid` + `FadeIn` gọn đẹp.
6. **Danh mục (`/products`) & Chi tiết sản phẩm (`/products/[slug]`):**
   - `/products`: Sidebar lọc sạch sẽ, chip bộ lọc đang bật có thể bấm `×` gỡ nhanh, thanh sắp xếp gọn, lưới sản phẩm stagger mượt.
   - `/products/[slug]`: Khung ảnh lớn có nền sáng dịu và zoom nhẹ khi hover, cụm giá + tiết kiệm nổi bật, bộ chọn số lượng gọn sắc nét, sản phẩm liên quan dùng `StaggerGrid`.
7. **Auth (`/login`, `/register`):**
   - Bố cục **split-screen 2 cột** gọn gàng trong 1 khung card bo tròn nổi (`rounded-3xl`): cột trái (ẩn trên mobile nhỏ) là panel thương hiệu Shop Giải Khát với mesh gradient ngọc lam + 3 điểm nổi bật; cột phải là form đăng nhập/đăng ký sạch đẹp, gọn khoảng trắng.
8. **Checkout (`/checkout`), VNPay Mock (`/payments/vnpay-mock`), Đơn hàng (`/orders`, `/orders/[code]`), Hồ sơ (`/profile`):**
   - `/checkout`: Thanh tiến trình 3 bước (*Giỏ hàng → Giao hàng & Thanh toán → Hoàn tất*), thẻ chọn phương thức thanh toán (COD / VietQR / VNPay) dạng radio card có viền nổi khi chọn, cột tóm tắt đơn sticky bên phải.
   - `/orders` & `/orders/[code]`: Thẻ đơn hàng gọn dễ quét mã/tổng tiền/trạng thái; trang chi tiết có **timeline tiến trình đơn hàng** (Chờ xác nhận → Đã xác nhận → Đang đóng gói → Đang giao → Hoàn tất) trực quan kèm khu vực VietQR nổi bật.
   - `/payments/vnpay-mock` & `/profile`: Đồng bộ bo góc, bóng đổ, tab mượt và form gọn đẹp theo Phong cách 1.

### 4.3. Admin & POS (11 trang + Shell & Primitives)

1. **`AdminSidebar.tsx` & `app/admin/layout.tsx`:**
   - **Light Crisp Collapsible Sidebar:**
     - Desktop có nút thu gọn (`PanelLeftClose` / `PanelLeftOpen`), chuyển mượt chiều rộng `w-64` ↔ `w-[76px]` và lưu lựa chọn vào `localStorage` (`sgk_admin_sidebar_collapsed`).
     - Khi thu gọn: chỉ hiện icon căn giữa rõ nét kèm `title` tooltip, nhóm con hiển thị gọn sạch; khi mở rộng: hiện đầy đủ label + nhóm menu có thanh active indicator mượt (`layoutId="admin-nav-active"`).
     - Không thay đổi cấu trúc/logic lọc quyền của `ADMIN_NAV_ITEMS` và `getVisibleAdminNav`.
   - **Admin Topbar (Desktop & Mobile):**
     - Sticky glass topbar (`h-14`) hiển thị Breadcrumb tự động theo `pathname` (vd: `Quản trị / Đơn bán hàng`), nút hành động nhanh **"Mở POS"** (hiện cho `Admin` và `Cashier` khi không đang ở `/admin/pos`), và badge tài khoản/vai trò gọn gàng.
     - Bọc `children` bằng `<PageTransition>` nhẹ (`0.18s`).
2. **`components/admin/AdminPrimitives.tsx` (dùng chung cho toàn bộ trang Admin):**
   - `AdminPageHeader`: tiêu đề, mô tả ngắn, badge đếm (tuỳ chọn) và cụm action button thẳng hàng gọn gàng.
   - `AdminFilterBar`: khung lọc/tìm kiếm bo tròn đồng nhất, nền trắng viền mảnh.
   - `AdminKpiCard`: thẻ KPI có icon badge màu theo nhóm (`teal`, `orange`, `emerald`, `amber`, `rose`, `sky`), hover nâng nhẹ, số `tabular-nums`.
   - `AdminEmptyState`: trạng thái trống có icon minh họa mềm và nút hành động (tuỳ chọn).
   - `AdminTableSkeleton`: khung skeleton shimmer theo số hàng/cột thay cho dòng chữ `"Đang tải..."`.
   - `AdminPagination`: thanh phân trang gọn đồng bộ.
3. **Dashboard (`/admin/page.tsx`) & `RevenueChart.tsx`:**
   - Sử dụng `AdminPageHeader` + lưới `AdminKpiCard` trong `StaggerGrid` (vẫn ẩn hoàn toàn Lợi nhuận/Giá vốn với `Cashier`).
   - Bộ chọn kỳ `7 ngày / 30 ngày / 12 tháng` có pill trượt mượt (`motion.span layoutId="dashboard-range-pill"`).
   - `RevenueChart`: tinh chỉnh lưới kẻ mờ thanh mảnh, gradient fill sâu mượt, custom tooltip kiểu glass trắng sắc nét.
   - Khu vực *Sản phẩm sắp hết hàng*: thêm thanh progress bar hiển thị mức tồn kho trực quan (đỏ khi = 0, cam khi ≤ 5, vàng khi ≤ 10).
4. **POS (`/admin/pos/page.tsx`):**
   - Tối ưu mật độ hiển thị gọn mắt để vừa màn hình laptop `1366x768` trở lên không phải cuộn thừa.
   - Trên mỗi thẻ sản phẩm POS: hiển thị **badge số lượng đang có trong tab hóa đơn hiện tại** (màu teal nổi bật) + viền highlight nhẹ khi sản phẩm đang nằm trong giỏ + hiệu ứng nhấn nhanh (`active:scale-[0.97]`).
   - Thanh tab nhiều hóa đơn (Hóa đơn 1, 2, 3...) rõ ràng, chuyển tab mượt; bảng thanh toán bên phải phân cấp rõ tổng tiền, giảm giá voucher, tiền khách đưa, tiền thừa lớn dễ đọc.
5. **Đồng bộ 9 trang quản lý (`/admin/orders`, `/admin/products`, `/admin/purchases`, `/admin/inventory`, `/admin/vouchers`, `/admin/catalog`, `/admin/customers`, `/admin/staff`, `/admin/reports`):**
   - Áp dụng đồng bộ `AdminPageHeader`, `AdminFilterBar`, `AdminTableSkeleton`, `AdminEmptyState`, `AdminPagination`, bảng gọn sạch có hover row êm và dialog/tabs mượt từ lớp primitives.
   - Bảo toàn 100% logic API, query keys, validation, RBAC (`CostPrice` ẩn với `Cashier`, `Admin`-only checks ở `vouchers`, `staff`, `reports`).

---

### 4.4. Ràng buộc kỹ thuật & Edge Cases (Builder Review Calls)

1. **An toàn cho SSR & Vitest (`jsdom`):**
   - `FadeIn` và `StaggerGrid` phải kiểm tra khả năng hỗ trợ `IntersectionObserver` (`typeof window !== "undefined" && typeof IntersectionObserver !== "undefined"`). Khi chạy trong môi trường không có `IntersectionObserver` (SSR hoặc jsdom unit test), tự động fallback sang render không chặn (`initial={false}`), tuyệt đối không throw runtime error.
   - `AnimatedNumber` render ngay giá trị đích khi `useReducedMotion()` bật hoặc trong SSR/test.
2. **Không gây React Hydration Mismatch:**
   - Trạng thái `collapsed` của `AdminSidebar` (`localStorage` key `sgk_admin_sidebar_collapsed`) và trạng thái `scrolled` của `Navbar` đều khởi tạo giá trị tĩnh an toàn (`false`), chỉ đồng bộ sau khi mount trong `useEffect`.
3. **Điều hướng đầy đủ khi Admin Sidebar thu gọn (`collapsed = true`):**
   - Với các mục cha có `children` (*Nhập hàng & Kho* → Phiếu nhập hàng / Nhật ký tồn kho; *Danh mục & Đối tác* → Danh mục & NCC / Khách hàng / Nhân viên), khi sidebar thu gọn sang chế độ icon (`76px`), flatten các trang con được RBAC cho phép thành từng nút icon độc lập có icon phân biệt và `title`/`aria-label` rõ ràng để người dùng truy cập 1 click tới mọi trang mà không cần mở rộng lại sidebar.
4. **Dọn dẹp timer & Radix exit animation:**
   - Nút `ProductCard` (`justAdded` 1200ms) và `VoucherCard` (`copied` 1800ms) đều dọn `timeoutRef` khi unmount.
   - Radix `Dialog`, `Sheet`, `DropdownMenu`, `Select` dùng CSS `@keyframes` trên `data-[state=open]` và `data-[state=closed]` để Radix tự động chờ exit animation hoàn tất trước khi unmount.

## 5. Chiến lược kiểm chứng (Verification)

1. **Automated tests (Vitest):**
   - Toàn bộ 45 unit/component test hiện có phải tiếp tục **PASS 100%** (không cần sửa test cũ để "chiều" UI mới).
   - Bổ sung unit test cho các helper/component mới (ví dụ: `AdminSidebar` collapse state / breadcrumb mapping trong `AdminPrimitives`, `ProductCard` phản hồi `"Đã thêm"`, `MotionPrimitives` / `AnimatedNumber`).
2. **Static checks:** `npx tsc --noEmit`, `npm run lint` (hoặc kiểm tra lỗi mới), `npm run build` (18/18 routes build xanh).
3. **Live runtime check:** Khởi động lại `shop-web` sau khi build và kiểm tra trực tiếp HTTP 200 trên toàn bộ 18 routes + chụp kiểm tra trực quan (nếu cần) để xác nhận không có lỗi hydration hay console error.
