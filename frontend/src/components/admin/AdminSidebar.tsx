"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  CupSoda,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Package,
  ReceiptText,
  ShoppingCart,
  TicketPercent,
  Users,
  UserCog,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { getUserRoleLabel } from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { UserRole } from "@/types/api";

export interface AdminNavItem {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  children?: { label: string; href: string; roles: UserRole[] }[];
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    key: "dashboard",
    label: "Tổng quan",
    href: "/admin",
    icon: LayoutDashboard,
    roles: ["Admin", "Cashier"],
  },
  {
    key: "pos",
    label: "Bán tại quầy (POS)",
    href: "/admin/pos",
    icon: ShoppingCart,
    roles: ["Admin", "Cashier"],
  },
  {
    key: "orders",
    label: "Đơn bán hàng",
    href: "/admin/orders",
    icon: ReceiptText,
    roles: ["Admin", "Cashier"],
  },
  {
    key: "products",
    label: "Sản phẩm",
    href: "/admin/products",
    icon: Package,
    roles: ["Admin", "Warehouse", "Cashier"],
  },
  {
    key: "inventory",
    label: "Nhập hàng & Kho",
    href: "/admin/purchases",
    icon: Warehouse,
    roles: ["Admin", "Warehouse"],
    children: [
      {
        label: "Phiếu nhập hàng",
        href: "/admin/purchases",
        roles: ["Admin", "Warehouse"],
      },
      {
        label: "Nhật ký tồn kho",
        href: "/admin/inventory",
        roles: ["Admin", "Warehouse"],
      },
    ],
  },
  {
    key: "vouchers",
    label: "Khuyến mãi (Voucher)",
    href: "/admin/vouchers",
    icon: TicketPercent,
    roles: ["Admin"],
  },
  {
    key: "partners",
    label: "Danh mục & Đối tác",
    href: "/admin/catalog",
    icon: FolderKanban,
    roles: ["Admin", "Cashier", "Warehouse"],
    children: [
      {
        label: "Danh mục & NCC",
        href: "/admin/catalog",
        roles: ["Admin", "Warehouse"],
      },
      {
        label: "Khách hàng",
        href: "/admin/customers",
        roles: ["Admin", "Cashier"],
      },
      {
        label: "Nhân viên",
        href: "/admin/staff",
        roles: ["Admin"],
      },
    ],
  },
  {
    key: "reports",
    label: "Báo cáo",
    href: "/admin/reports",
    icon: BarChart3,
    roles: ["Admin"],
  },
];

export function getVisibleAdminNav(role: UserRole): AdminNavItem[] {
  return ADMIN_NAV_ITEMS.filter((item) => item.roles.includes(role))
    .map((item) => ({
      ...item,
      children: item.children?.filter((child) => child.roles.includes(role)),
    }))
    .filter((item) => !item.children || item.children.length > 0);
}

interface AdminSidebarProps {
  onNavigate?: () => void;
}

export function AdminSidebar({ onNavigate }: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  if (!user) return null;

  const navItems = getVisibleAdminNav(user.role);

  const handleLogout = async () => {
    await logout();
    toast.success("Đã đăng xuất khỏi khu vực quản trị.");
    router.replace("/login");
  };

  return (
    <aside className="flex h-full flex-col border-r border-slate-200 bg-white">
      {/* Brand header */}
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
          <CupSoda className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900">
            Shop Giải Khát
          </p>
          <p className="truncate text-[11px] font-medium text-muted-foreground">
            Quản trị & Bán hàng
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const visibleChildren = item.children ?? [];
          const hasChildren = visibleChildren.length > 0;
          const defaultHref = hasChildren ? visibleChildren[0].href : item.href;

          const isParentActive =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(item.href) ||
                visibleChildren.some((c) => pathname.startsWith(c.href));

          return (
            <div key={item.key} className="space-y-1">
              <Link
                href={defaultHref}
                onClick={onNavigate}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isParentActive
                    ? "bg-primary/10 font-semibold text-primary-hover"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>

              {hasChildren && (
                <div className="ml-4 space-y-0.5 border-l border-slate-200 pl-3">
                  {visibleChildren.map((child) => {
                    const childActive = pathname.startsWith(child.href);
                    return (
                      <Link
                        key={child.href}
                        href={child.href}
                        onClick={onNavigate}
                        className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          childActive
                            ? "bg-teal-50 font-semibold text-primary-hover"
                            : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        {child.href.includes("customers") ? (
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : child.href.includes("staff") ? (
                          <UserCog className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : child.href.includes("inventory") ? (
                          <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : null}
                        <span>{child.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer: user card + storefront link + logout */}
      <div className="border-t border-slate-200 p-3.5">
        <div className="mb-3 rounded-xl bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-slate-900">
              {user.fullName}
            </p>
            <Badge variant="default" className="shrink-0 text-[10px]">
              {getUserRoleLabel(user.role)}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            @{user.username}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="rounded-xl text-xs"
          >
            <Link href="/" onClick={onNavigate}>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Gian hàng
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-xl text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            onClick={handleLogout}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Đăng xuất
          </Button>
        </div>
      </div>
    </aside>
  );
}
