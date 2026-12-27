# UI/UX & Motion Polish Implementation Plan — Shop Giải Khát v2

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nâng cấp toàn diện giao diện và trải nghiệm tương tác của toàn bộ 21 trang frontend (Storefront + Admin/POS) theo phong cách *Fresh Glass & Crisp Workspace* với hệ thống hiệu ứng mượt mà, bố cục gọn đẹp và đồng bộ.

**Architecture:** Xây dựng nền tảng Design Tokens + CSS Keyframes + `motion/react` wrappers (`MotionPrimitives`) và nâng cấp trực tiếp các Radix UI primitives (`Dialog`, `Sheet`, `DropdownMenu`, `Select`, `Button`, `Card`, `Skeleton`, `Table`, `Tabs`) để toàn ứng dụng tự động hưởng lợi animation mượt. Sau đó nâng cấp đồng bộ lớp Storefront (Navbar/Footer/ProductCard/CartDrawer + 10 trang) và lớp Admin/POS (Light Collapsible Sidebar + Sticky Topbar + `AdminPrimitives` + Dashboard/POS + 9 trang quản lý) mà không làm thay đổi hợp đồng API hay logic RBAC.

**Tech Stack:** Next.js 15 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Radix UI, Lucide Icons, Recharts, `motion` (v12, `motion/react`), Vitest + Testing Library.

**Spec:** `docs/specs/2026-12-27-ui-ux-polish-design.md`

## Global Constraints

- Phong cách thống nhất: *Fresh Glass & Crisp Workspace* (nền `#f8fafb`, primary teal `#0d9488`, emerald `#10b981`, accent orange `#f97316`, font `Be Vietnam Pro`, số liệu dùng `tabular-nums`).
- Không thay đổi Backend API, CSDL, DTO contract, hoặc quy tắc RBAC (`Cashier` không thấy `CostPrice`/`GrossProfit`/`Reports`/Export; `Warehouse` redirect khỏi Dashboard sang `/admin/inventory`).
- Mọi chuyển động tương tác phải nhanh gọn (`150ms–260ms`), không chặn click, và tôn trọng `prefers-reduced-motion` thông qua `<MotionConfig reducedMotion="user">` và `@media (prefers-reduced-motion: reduce)`.
- Bảo toàn 100% 45 bài test Vitest hiện có: giữ nguyên quy tắc giảm giá thật (`salePrice != null && salePrice < unitPrice`), các nhãn `"Còn ít"`, `"Hết hàng"`, `/Thêm vào giỏ/i`, các exports của `CartDrawer` và `AdminSidebar`.
- Không dùng dữ liệu giả/fake stock/fake review; mọi dữ liệu kể cả showcase ở Hero phải lấy từ API thật.

## Review Focus

- **jsdom / SSR thiếu `IntersectionObserver`:** `FadeIn` và `StaggerGrid` phải kiểm tra `typeof window !== "undefined" && typeof IntersectionObserver !== "undefined"` để không bao giờ crash khi render trong Vitest hoặc SSR (pinned in Task 1 test).
- **Hydration mismatch từ `localStorage` & `window.scrollY`:** Trạng thái `collapsed` của `AdminSidebar` và `scrolled` của `Navbar` phải khởi tạo `false` ở render đầu tiên và chỉ đọc/gắn listener trong `useEffect` (pinned in Task 2 & Task 5).
- **Mất đường dẫn trang con khi Admin Sidebar thu gọn:** Khi `collapsed = true`, mọi mục có `children` (*Nhập hàng & Kho*, *Danh mục & Đối tác*) phải được flatten thành nút icon độc lập tôn trọng đúng RBAC của từng vai trò (pinned in Task 5 test).
- **Rò rỉ timer khi unmount:** Timer reset trạng thái `"Đã thêm"` trên `ProductCard` và `"Đã sao chép"` trên `VoucherCard` phải được `clearTimeout` khi unmount (pinned in Task 2 test).
- **Radix overlay unmount mất exit animation:** `Dialog`, `Sheet`, `DropdownMenu`, `Select` phải gắn CSS `@keyframes` cho cả `data-[state=open]` và `data-[state=closed]` để animation đóng chạy trọn vẹn (pinned in Task 1).

---

### Task 1: Design System Tokens, CSS Keyframes, `motion` & Core UI Primitives

**Files:**
- Modify: `frontend/package.json` (add `motion`)
- Modify: `frontend/src/app/globals.css`
- Modify: `frontend/src/components/providers.tsx`
- Create: `frontend/src/components/motion/MotionPrimitives.tsx`
- Modify: `frontend/src/components/ui/button.tsx`
- Modify: `frontend/src/components/ui/card.tsx`
- Modify: `frontend/src/components/ui/skeleton.tsx`
- Modify: `frontend/src/components/ui/dialog.tsx`
- Modify: `frontend/src/components/ui/sheet.tsx`
- Modify: `frontend/src/components/ui/dropdown-menu.tsx`
- Modify: `frontend/src/components/ui/select.tsx`
- Modify: `frontend/src/components/ui/table.tsx`
- Modify: `frontend/src/components/ui/tabs.tsx`
- Modify: `frontend/src/components/ui/input.tsx`
- Modify: `frontend/src/components/ui/textarea.tsx`
- Modify: `frontend/src/components/ui/badge.tsx`
- Test: `frontend/src/components/motion/__tests__/motion-primitives.test.tsx`

**Interfaces:**
- Produces in `frontend/src/components/motion/MotionPrimitives.tsx`:
  - `export function FadeIn(props: { children: React.ReactNode; className?: string; delay?: number; y?: number }): React.JSX.Element`
  - `export function StaggerGrid(props: { children: React.ReactNode; className?: string; staggerDelay?: number }): React.JSX.Element`
  - `export function StaggerItem(props: { children: React.ReactNode; className?: string }): React.JSX.Element`
  - `export function PageTransition(props: { children: React.ReactNode; className?: string }): React.JSX.Element`
  - `export function AnimatedNumber(props: { value: number; formatter?: (n: number) => string; className?: string }): React.JSX.Element`
- Produces in `frontend/src/app/globals.css`:
  - Utility classes `.glass-surface`, `.skeleton-shimmer`, `.btn-shimmer`, `.animate-float-slow`, `.voucher-ticket`, plus Radix open/close animation classes `.radix-overlay-anim`, `.radix-dialog-anim`, `.radix-sheet-right-anim`, `.radix-sheet-left-anim`, `.radix-popover-anim`.

- [ ] **Step 1: Cài đặt thư viện `motion`**
  Run: `cd frontend && npm install motion`
  Expected: `motion` có mặt trong `frontend/package.json` và cài thành công không xung đột React 19.

- [ ] **Step 2: Viết failing test cho `MotionPrimitives`**
  Create `frontend/src/components/motion/__tests__/motion-primitives.test.tsx`:
  ```tsx
  import { describe, expect, it } from "vitest";
  import { render, screen } from "@testing-library/react";
  import "@testing-library/jest-dom/vitest";
  import {
    AnimatedNumber,
    FadeIn,
    PageTransition,
    StaggerGrid,
    StaggerItem,
  } from "@/components/motion/MotionPrimitives";

  describe("MotionPrimitives", () => {
    it("renders FadeIn, StaggerGrid, StaggerItem and PageTransition safely when IntersectionObserver is absent", () => {
      const originalIO = globalThis.IntersectionObserver;
      // @ts-expect-error simulate jsdom without IntersectionObserver
      delete globalThis.IntersectionObserver;
      try {
        render(
          <PageTransition>
            <FadeIn>
              <h1>Xin chào</h1>
            </FadeIn>
            <StaggerGrid>
              <StaggerItem>
                <span>Mục 1</span>
              </StaggerItem>
            </StaggerGrid>
          </PageTransition>
        );
        expect(screen.getByText("Xin chào")).toBeInTheDocument();
        expect(screen.getByText("Mục 1")).toBeInTheDocument();
      } finally {
        globalThis.IntersectionObserver = originalIO;
      }
    });

    it("formats AnimatedNumber cleanly with custom formatter", () => {
      render(<AnimatedNumber value={150000} formatter={(v) => `${v} đ`} />);
      expect(screen.getByText("150000 đ")).toBeInTheDocument();
    });
  });
  ```

- [ ] **Step 3: Chạy test xác nhận FAIL trước khi implement**
  Run: `cd frontend && npx vitest run src/components/motion/__tests__/motion-primitives.test.tsx`
  Expected: FAIL với lỗi không tìm thấy module `@/components/motion/MotionPrimitives`.

- [ ] **Step 4: Implement `MotionPrimitives.tsx`, nâng cấp `globals.css`, `providers.tsx`, và toàn bộ `components/ui/*`**
  - Implement `MotionPrimitives.tsx` dùng `motion/react`, guard `typeof window !== "undefined" && typeof IntersectionObserver !== "undefined"`, và `useReducedMotion()`.
  - Cập nhật `globals.css` với tokens *Fresh Glass & Crisp Workspace*, keyframes Radix open/close, `.glass-surface`, `.skeleton-shimmer`, `.btn-shimmer`, `.voucher-ticket`, `@media (prefers-reduced-motion: reduce)`.
  - Cập nhật `providers.tsx` bọc `<MotionConfig reducedMotion="user">` và nâng cấp kiểu dáng `<Toaster>`.
  - Nâng cấp `button`, `card`, `skeleton`, `dialog`, `sheet`, `dropdown-menu`, `select`, `table`, `tabs`, `input`, `textarea`, `badge` theo thiết kế ở Section 4.1.

- [ ] **Step 5: Chạy verification & commit Task 1**
  Run: `cd frontend && npm test && npx tsc --noEmit`
  Expected: PASS toàn bộ test (45 cũ + test mới), 0 lỗi TypeScript.
  Commit: `feat(ui): add motion foundation, fresh glass tokens and animated ui primitives`

---

### Task 2: Storefront Core Components (`Navbar`, `Footer`, `ProductCard`, `CartDrawer`)

**Files:**
- Modify: `frontend/src/components/storefront/Navbar.tsx`
- Modify: `frontend/src/components/storefront/Footer.tsx`
- Modify: `frontend/src/components/storefront/ProductCard.tsx`
- Modify: `frontend/src/components/storefront/CartDrawer.tsx`
- Modify: `frontend/src/components/storefront/__tests__/storefront-components.test.tsx`

**Interfaces:**
- Consumes: `MotionPrimitives`, CSS `.glass-surface`, updated `Button`/`Sheet`/`DropdownMenu`.
- Preserves exports:
  - `ProductCard`, `ProductCardProps`
  - `CartDrawer`, `FREE_SHIPPING_THRESHOLD`, `STANDARD_SHIPPING_FEE`, `calcShippingProgress`, `ShippingProgress`

- [ ] **Step 1: Bổ sung test phản hồi nút `"Đã thêm"` và cleanup timer cho `ProductCard`**
  Add test in `frontend/src/components/storefront/__tests__/storefront-components.test.tsx` asserting:
  - Clicking `/Thêm vào giỏ/i` adds item to cart store and switches button feedback text to `/Đã thêm/i`, then resets back to `/Thêm vào giỏ/i` after timeout (using fake timers) without leaking timers on unmount.

- [ ] **Step 2: Chạy test mới xác nhận FAIL**
  Run: `cd frontend && npx vitest run src/components/storefront/__tests__/storefront-components.test.tsx`
  Expected: FAIL ở assertion mong đợi `/Đã thêm/i` vì nút hiện chưa đổi trạng thái.

- [ ] **Step 3: Nâng cấp `ProductCard.tsx`, `Navbar.tsx`, `CartDrawer.tsx`, `Footer.tsx`**
  - `ProductCard.tsx`: nền ảnh radial dịu, hover lift + scale mượt, state `justAdded` 1200ms với `timeoutRef` dọn dẹp trong `useEffect` cleanup, giữ nguyên 100% logic badge giảm giá thật/Còn ít/Hết hàng.
  - `Navbar.tsx`: `glass-surface` sticky, `scrolled` state cập nhật qua passive scroll listener trong `useEffect`, badge giỏ hàng có spring animation (`motion.span`), popup gợi ý tìm kiếm mượt.
  - `CartDrawer.tsx`: thanh tiến độ Freeship gradient động mượt, `AnimatePresence` cho danh sách item trong giỏ, footer summary gọn đẹp.
  - `Footer.tsx`: bố cục gọn thoáng, phân cấp liên kết & payment badge rõ nét.

- [ ] **Step 4: Chạy verification & commit Task 2**
  Run: `cd frontend && npm test && npx tsc --noEmit`
  Expected: PASS 100%, 0 lỗi TypeScript.
  Commit: `feat(storefront): polish navbar glassmorphism, product card feedback and cart drawer`

---

### Task 3: Storefront Home, Catalog (`/products`), & Product Detail (`/products/[slug]`)

**Files:**
- Modify: `frontend/src/app/(storefront)/page.tsx`
- Modify: `frontend/src/app/(storefront)/products/page.tsx`
- Modify: `frontend/src/app/(storefront)/products/[slug]/page.tsx`

**Interfaces:**
- Consumes: `FadeIn`, `StaggerGrid`, `StaggerItem`, `PageTransition`, `ProductCard`, `.btn-shimmer`, `.voucher-ticket`, `.animate-float-slow`.

- [ ] **Step 1: Nâng cấp Trang chủ (`(storefront)/page.tsx`)**
  - Hero 2 cột Fresh Glass: bên trái badge + headline + CTA `.btn-shimmer` + trust pills; bên phải (desktop `lg+`) showcase 2 thẻ sản phẩm thật nổi từ `bestSellers` (dữ liệu API thật) + thẻ voucher active nổi nhẹ `.animate-float-slow`.
  - Nhóm đồ uống: màu icon và sắc nền dịu riêng cho từng nhóm (`coffee`, `tea`, `energy`, `water`, `milk`, `soda`, `nutrition`).
  - `VoucherCard`: thiết kế kiểu cuống vé `.voucher-ticket` với lỗ khuyết tròn 2 bên và đường đục lỗ nét đứt, cleanup `timeoutRef` khi unmount.
  - Bọc các section & lưới sản phẩm bằng `FadeIn` và `StaggerGrid`/`StaggerItem`.

- [ ] **Step 2: Nâng cấp Danh mục (`/products/page.tsx`) & Chi tiết sản phẩm (`/products/[slug]/page.tsx`)**
  - `/products`: thanh lọc gọn đẹp, hàng chip bộ lọc đang chọn bấm `×` gỡ nhanh từng tiêu chí, `StaggerGrid` cho danh sách sản phẩm, pagination đồng bộ.
  - `/products/[slug]`: khung ảnh lớn nền radial dịu + hover zoom, khối giá & mức tiết kiệm nổi bật, chọn số lượng sắc nét, sản phẩm liên quan dùng `StaggerGrid`.

- [ ] **Step 3: Chạy verification & commit Task 3**
  Run: `cd frontend && npm test && npx tsc --noEmit`
  Expected: PASS toàn bộ test, 0 lỗi TypeScript.
  Commit: `feat(storefront): redesign home hero, voucher tickets, catalog and product detail`

---

### Task 4: Storefront Auth (`/login`, `/register`), Checkout, VNPay Mock, Orders & Profile

**Files:**
- Modify: `frontend/src/app/(storefront)/login/page.tsx`
- Modify: `frontend/src/app/(storefront)/register/page.tsx`
- Modify: `frontend/src/app/(storefront)/checkout/page.tsx`
- Modify: `frontend/src/app/(storefront)/payments/vnpay-mock/page.tsx`
- Modify: `frontend/src/app/(storefront)/orders/page.tsx`
- Modify: `frontend/src/app/(storefront)/orders/[code]/page.tsx`
- Modify: `frontend/src/app/(storefront)/profile/page.tsx`

**Interfaces:**
- Consumes: `PageTransition`, `FadeIn`, updated `Card`, `Button`, `Tabs`, `Input`.

- [ ] **Step 1: Nâng cấp `/login` và `/register` sang bố cục Split-Screen 2 cột**
  - Khung card bo `rounded-3xl` nổi bật: cột trái visual thương hiệu Shop Giải Khát (mesh gradient ngọc lam + 3 ưu điểm nổi bật, ẩn trên mobile nhỏ); cột phải form đăng nhập/đăng ký gọn gàng, giữ nguyên toàn bộ schema Zod & logic redirect theo vai trò.

- [ ] **Step 2: Nâng cấp `/checkout` và `/payments/vnpay-mock`**
  - `/checkout`: thanh tiến trình 3 bước (*Giỏ hàng → Giao hàng & Thanh toán → Hoàn tất*), thẻ chọn COD / VietQR / VNPay dạng card nổi bật khi active, cột tóm tắt đơn sticky gọn đẹp, giữ nguyên toàn bộ logic địa chỉ/voucher/checkout.
  - `/payments/vnpay-mock`: thẻ giả lập cổng thanh toán sắc nét, nút xác nhận/hủy rõ phân cấp.

- [ ] **Step 3: Nâng cấp `/orders`, `/orders/[code]` và `/profile`**
  - `/orders`: thẻ đơn hàng gọn dễ quét mã đơn, trạng thái, thanh toán, tổng tiền `tabular-nums`.
  - `/orders/[code]`: thêm timeline tiến trình trạng thái đơn hàng trực quan (Chờ xác nhận → Đã xác nhận → Đang đóng gói → Đang giao → Hoàn tất; hoặc banner Đã hủy), làm nổi bật khung VietQR & đếm ngược thanh toán.
  - `/profile`: header hồ sơ có avatar chữ cái đầu + badge vai trò, tabs mượt gọn.

- [ ] **Step 4: Chạy verification & commit Task 4**
  Run: `cd frontend && npm test && npx tsc --noEmit`
  Expected: PASS toàn bộ test, 0 lỗi TypeScript.
  Commit: `feat(storefront): polish split-screen auth, checkout stepper and order timeline`

---

### Task 5: Admin Shell (Collapsible Light Sidebar + Topbar), Shared Primitives, Dashboard & POS

**Files:**
- Create: `frontend/src/components/admin/AdminPrimitives.tsx`
- Modify: `frontend/src/components/admin/AdminSidebar.tsx`
- Modify: `frontend/src/app/admin/layout.tsx`
- Modify: `frontend/src/components/admin/RevenueChart.tsx`
- Modify: `frontend/src/app/admin/page.tsx`
- Modify: `frontend/src/app/admin/pos/page.tsx`
- Test: `frontend/src/components/admin/__tests__/admin-primitives.test.tsx`

**Interfaces:**
- Produces in `frontend/src/components/admin/AdminPrimitives.tsx`:
  - `export function getAdminBreadcrumb(pathname: string): { section: string; page: string }`
  - `export function AdminPageHeader(props: { title: string; description?: string; badge?: React.ReactNode; actions?: React.ReactNode }): React.JSX.Element`
  - `export function AdminFilterBar(props: { children: React.ReactNode; className?: string }): React.JSX.Element`
  - `export function AdminKpiCard(props: { label: string; value: React.ReactNode; helper?: string; icon: React.ComponentType<{ className?: string }>; tone?: "teal" | "orange" | "emerald" | "amber" | "rose" | "sky"; className?: string }): React.JSX.Element`
  - `export function AdminEmptyState(props: { icon: React.ComponentType<{ className?: string }>; title: string; description?: string; action?: React.ReactNode }): React.JSX.Element`
  - `export function AdminTableSkeleton(props: { rows?: number; cols?: number }): React.JSX.Element`
  - `export function AdminPagination(props: { page: number; totalPages: number; totalCount?: number; onPageChange: (next: number) => void }): React.JSX.Element`
- Produces in `frontend/src/components/admin/AdminSidebar.tsx`:
  - Preserves `ADMIN_NAV_ITEMS`, `getVisibleAdminNav(role)`.
  - Adds `export function getCollapsedAdminNavLinks(role: UserRole): { key: string; label: string; href: string; icon: React.ComponentType<{ className?: string }> }[]`
  - Updates `AdminSidebar` props: `{ collapsed?: boolean; onToggleCollapse?: () => void; onNavigate?: () => void }`.

- [ ] **Step 1: Viết failing unit test cho `getAdminBreadcrumb` và `getCollapsedAdminNavLinks` (RBAC)**
  Create `frontend/src/components/admin/__tests__/admin-primitives.test.tsx` kiểm tra:
  - `getAdminBreadcrumb("/admin/orders")` trả về `{ section: "Quản trị", page: "Đơn bán hàng" }`, `/admin/pos` → `"Bán tại quầy (POS)"`, `/admin` → `"Tổng quan kinh doanh"`.
  - `getCollapsedAdminNavLinks("Admin")` chứa đủ các trang con `/admin/purchases`, `/admin/inventory`, `/admin/catalog`, `/admin/customers`, `/admin/staff`, `/admin/reports`.
  - `getCollapsedAdminNavLinks("Cashier")` có `/admin/pos`, `/admin/customers` nhưng KHÔNG có `/admin/reports`, `/admin/staff`, `/admin/vouchers`, `/admin/purchases`.
  - `getCollapsedAdminNavLinks("Warehouse")` có `/admin/purchases`, `/admin/inventory`, `/admin/catalog`, `/admin/products` nhưng KHÔNG có `/admin/pos`, `/admin/reports`, `/admin/staff`.

- [ ] **Step 2: Chạy test xác nhận FAIL**
  Run: `cd frontend && npx vitest run src/components/admin/__tests__/admin-primitives.test.tsx`
  Expected: FAIL vì chưa có `AdminPrimitives.tsx` và `getCollapsedAdminNavLinks`.

- [ ] **Step 3: Implement `AdminPrimitives.tsx`, nâng cấp `AdminSidebar.tsx` và `app/admin/layout.tsx`**
  - `AdminSidebar.tsx`: Light Crisp Sidebar hỗ trợ `collapsed`, active highlight mượt (`motion.span layoutId="admin-nav-active"`), khi thu gọn dùng `getCollapsedAdminNavLinks(user.role)` để hiện đủ nút icon kèm `title`/`aria-label`.
  - `app/admin/layout.tsx`: state `collapsed` đọc từ `localStorage` (`sgk_admin_sidebar_collapsed`) trong `useEffect`, thêm Sticky Glass Topbar trên desktop/mobile chứa Breadcrumb từ `getAdminBreadcrumb(pathname)`, nút nhanh **"Mở POS"** (cho `Admin`/`Cashier` khi không ở `/admin/pos`), và badge vai trò; bọc `{children}` bằng `<PageTransition>`.

- [ ] **Step 4: Nâng cấp `RevenueChart.tsx`, Dashboard (`/admin/page.tsx`) và POS (`/admin/pos/page.tsx`)**
  - `RevenueChart.tsx`: nâng cấp grid mảnh, gradient mềm, tooltip glass trắng rõ nét.
  - `/admin/page.tsx`: dùng `AdminPageHeader`, `StaggerGrid` + `AdminKpiCard` (giữ nguyên ẩn Lợi nhuận/Giá vốn với `Cashier`), pill chọn kỳ trượt mượt (`layoutId="dashboard-range-pill"`), thanh mức tồn kho trực quan trong bảng sắp hết hàng.
  - `/admin/pos/page.tsx`: hiện badge số lượng đang có trong hóa đơn ngay góc thẻ sản phẩm + viền teal khi đã chọn + phản hồi nhấn `active:scale-[0.97]`, thanh tab hóa đơn và cột thanh toán phân cấp rõ gọn.

- [ ] **Step 5: Chạy verification & commit Task 5**
  Run: `cd frontend && npm test && npx tsc --noEmit`
  Expected: PASS toàn bộ test, 0 lỗi TypeScript.
  Commit: `feat(admin): add collapsible sidebar, topbar, admin primitives and polish dashboard & POS`

---

### Task 6: Unify 9 Admin Management Pages & Full Verification

**Files:**
- Modify: `frontend/src/app/admin/orders/page.tsx`
- Modify: `frontend/src/app/admin/products/page.tsx`
- Modify: `frontend/src/app/admin/purchases/page.tsx`
- Modify: `frontend/src/app/admin/inventory/page.tsx`
- Modify: `frontend/src/app/admin/vouchers/page.tsx`
- Modify: `frontend/src/app/admin/catalog/page.tsx`
- Modify: `frontend/src/app/admin/customers/page.tsx`
- Modify: `frontend/src/app/admin/staff/page.tsx`
- Modify: `frontend/src/app/admin/reports/page.tsx`

**Interfaces:**
- Consumes: `AdminPageHeader`, `AdminFilterBar`, `AdminKpiCard`, `AdminEmptyState`, `AdminTableSkeleton`, `AdminPagination`, `FadeIn`, `StaggerGrid`.

- [ ] **Step 1: Đồng bộ nhóm Vận hành & Kho (`/admin/orders`, `/admin/products`, `/admin/purchases`, `/admin/inventory`)**
  - Áp dụng `AdminPageHeader`, `AdminFilterBar`, `AdminTableSkeleton`, `AdminEmptyState`, `AdminPagination`, bo góc `rounded-2xl`, `tabular-nums`, giữ nguyên 100% logic API, RBAC (`CostPrice` ẩn với `Cashier`), upload ảnh, nhận hàng idempotent và nhật ký tồn kho.

- [ ] **Step 2: Đồng bộ nhóm Khuyến mãi, Danh mục, Đối tác & Báo cáo (`/admin/vouchers`, `/admin/catalog`, `/admin/customers`, `/admin/staff`, `/admin/reports`)**
  - Áp dụng `AdminPageHeader`, `AdminFilterBar`, `AdminKpiCard` (ở `/admin/reports`), `AdminTableSkeleton`, `AdminEmptyState`, `AdminPagination`, bảo toàn 100% quyền `Admin`-only và export Excel/PDF.

- [ ] **Step 3: Chạy full verification suite & production build**
  Run: `cd frontend && npm test && npx tsc --noEmit && npm run build`
  Expected: PASS 100% Vitest, 0 lỗi TypeScript, Next.js build thành công 18/18 routes.

- [ ] **Step 4: Commit Task 6**
  Commit: `feat(admin): unify all 9 management pages with fresh workspace primitives`

- [ ] **Step 5: Khởi chạy lại `shop-api` & `shop-web` và kiểm tra live 18 routes HTTP 200**
  Verify cả Backend & Frontend chạy ổn định trên `http://localhost:3000` và `http://localhost:5000` để người dùng mở test ngay.
