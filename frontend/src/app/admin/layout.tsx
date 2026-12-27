"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronRight,
  Menu,
  ShieldAlert,
  ShoppingCart,
} from "lucide-react";
import { getUserRoleLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { getAdminBreadcrumb } from "@/components/admin/AdminPrimitives";
import { PageTransition } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const SIDEBAR_COLLAPSED_KEY = "sgk_admin_sidebar_collapsed";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (saved === "true") {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleCollapse = React.useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  React.useEffect(() => {
    if (!isInitialized) return;
    if (!user) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname || "/admin")}`);
    }
  }, [isInitialized, user, pathname, router]);

  if (!isInitialized || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 text-sm text-muted-foreground">
        Đang xác thực quyền quản trị...
      </div>
    );
  }

  if (user.role === "Customer") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="max-w-md rounded-3xl p-8 text-center shadow-lg">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Không có quyền truy cập
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Khu vực quản trị chỉ dành cho Quản trị viên, Thu ngân hoặc Thủ kho.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link href="/">Quay về trang chủ</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const breadcrumb = getAdminBreadcrumb(pathname || "/admin");
  const canOpenPos =
    (user.role === "Admin" || user.role === "Cashier") &&
    !pathname.startsWith("/admin/pos");

  return (
    <div className="flex min-h-screen bg-[#f6f9fa]">
      {/* Desktop collapsible sidebar */}
      <div
        className={cn(
          "hidden shrink-0 transition-[width] duration-200 ease-out lg:block",
          sidebarCollapsed ? "w-[76px]" : "w-64"
        )}
      >
        <div className="sticky top-0 h-screen">
          <AdminSidebar
            collapsed={sidebarCollapsed}
            onToggleCollapse={handleToggleCollapse}
          />
        </div>
      </div>

      {/* Mobile sidebar sheet */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Menu quản trị</SheetTitle>
            <SheetDescription>Điều hướng khu vực quản trị</SheetDescription>
          </SheetHeader>
          <AdminSidebar onNavigate={() => setMobileMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Main workspace area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Glass Topbar (Desktop & Mobile) */}
        <header className="glass-surface sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200/80 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8.5 rounded-lg px-2.5 lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Menu</span>
            </Button>

            <nav
              aria-label="Breadcrumb quản trị"
              className="flex min-w-0 items-center gap-1.5 text-sm"
            >
              <span className="hidden text-muted-foreground sm:inline">
                {breadcrumb.section}
              </span>
              <ChevronRight
                className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:inline"
                aria-hidden="true"
              />
              <span className="truncate font-semibold text-slate-900">
                {breadcrumb.page}
              </span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {canOpenPos && (
              <Button
                asChild
                size="sm"
                variant="accent"
                className="h-8.5 rounded-xl px-3 text-xs font-semibold"
              >
                <Link href="/admin/pos">
                  <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Mở POS</span>
                  <span className="sm:hidden">POS</span>
                </Link>
              </Button>
            )}

            <div className="hidden items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 py-1 pl-2 pr-3 sm:flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-50 text-[11px] font-bold text-teal-800">
                {user.fullName.charAt(0).toUpperCase()}
              </span>
              <span className="max-w-[120px] truncate text-xs font-semibold text-slate-800">
                {user.fullName}
              </span>
              <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                {getUserRoleLabel(user.role)}
              </Badge>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7">
          <PageTransition key={pathname}>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
