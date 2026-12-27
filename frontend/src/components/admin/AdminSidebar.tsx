"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  BarChart3,
  Boxes,
  ClipboardPlus,
  CupSoda,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  ShoppingCart,
  TicketPercent,
  UserCog,
  Users,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { getUserRoleLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { UserRole } from "@/types/api";

export interface AdminNavChild {
  label: string;
  href: string;
  roles: UserRole[];
  icon?: React.ComponentType<{ className?: string }>;
}

export interface AdminNavItem {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  children?: AdminNavChild[];
}

export interface CollapsedAdminNavLink {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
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
        icon: ClipboardPlus,
      },
      {
        label: "Nhật ký tồn kho",
        href: "/admin/inventory",
        roles: ["Admin", "Warehouse"],
        icon: Boxes,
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
        icon: FolderKanban,
      },
      {
        label: "Khách hàng",
        href: "/admin/customers",
        roles: ["Admin", "Cashier"],
        icon: Users,
      },
      {
        label: "Nhân viên",
        href: "/admin/staff",
        roles: ["Admin"],
        icon: UserCog,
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

export function getCollapsedAdminNavLinks(
  role: UserRole
): CollapsedAdminNavLink[] {
  const visible = getVisibleAdminNav(role);
  const links: CollapsedAdminNavLink[] = [];

  for (const item of visible) {
    if (item.children && item.children.length > 0) {
      for (const child of item.children) {
        links.push({
          key: `${item.key}-${child.href}`,
          label: child.label,
          href: child.href,
          icon: child.icon ?? item.icon,
        });
      }
    } else {
      links.push({
        key: item.key,
        label: item.label,
        href: item.href,
        icon: item.icon,
      });
    }
  }

  return links;
}

interface AdminSidebarProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}

export function AdminSidebar({
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  if (!user) return null;

  const navItems = getVisibleAdminNav(user.role);
  const collapsedLinks = getCollapsedAdminNavLinks(user.role);

  const handleLogout = async () => {
    await logout();
    toast.success("Đã đăng xuất khỏi khu vực quản trị.");
    router.replace("/login");
  };

  const isHrefActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  return (
    <aside className="flex h-full flex-col border-r border-slate-200/80 bg-white">
      {/* Brand header */}
      <div
        className={cn(
          "flex h-14 items-center border-b border-slate-200/70 transition-all",
          collapsed ? "justify-center px-2" : "justify-between px-4"
        )}
      >
        <Link
          href={user.role === "Warehouse" ? "/admin/inventory" : "/admin"}
          onClick={onNavigate}
          title="Shop Giải Khát Admin"
          className="flex min-w-0 items-center gap-2.5"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 via-primary to-teal-700 text-white shadow-sm shadow-teal-600/20">
            <CupSoda className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-900">
                Shop Giải Khát
              </p>
              <p className="truncate text-[10px] font-medium text-muted-foreground">
                Quản trị &amp; POS
              </p>
            </div>
          )}
        </Link>

        {!collapsed && onToggleCollapse && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            title="Thu gọn thanh bên"
            aria-label="Thu gọn thanh bên"
            className="h-8 w-8 shrink-0 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      {/* Navigation */}
      <nav
        aria-label="Điều hướng quản trị"
        className={cn(
          "flex-1 overflow-y-auto py-3",
          collapsed ? "space-y-1.5 px-2" : "space-y-1 px-3"
        )}
      >
        {collapsed ? (
          <>
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Mở rộng thanh bên"
                aria-label="Mở rộng thanh bên"
                className="mx-auto mb-2 flex h-9 w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {collapsedLinks.map((link) => {
              const Icon = link.icon;
              const active = isHrefActive(link.href);
              return (
                <Link
                  key={link.key}
                  href={link.href}
                  onClick={onNavigate}
                  title={link.label}
                  aria-label={link.label}
                  className={cn(
                    "relative mx-auto flex h-10 w-11 items-center justify-center rounded-xl transition-colors",
                    active
                      ? "bg-teal-50 text-teal-800"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-nav-active-collapsed"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-primary"
                    />
                  )}
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </Link>
              );
            })}
          </>
        ) : (
          navItems.map((item) => {
            const Icon = item.icon;
            const visibleChildren = item.children ?? [];
            const hasChildren = visibleChildren.length > 0;
            const defaultHref = hasChildren
              ? visibleChildren[0].href
              : item.href;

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
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    isParentActive
                      ? "bg-teal-50/90 font-semibold text-teal-800"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                  )}
                >
                  {isParentActive && !hasChildren && (
                    <motion.span
                      layoutId="admin-nav-active"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-primary"
                    />
                  )}
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isParentActive ? "text-primary" : "text-slate-400"
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>

                {hasChildren && (
                  <div className="ml-4 space-y-0.5 border-l border-slate-200/80 pl-3">
                    {visibleChildren.map((child) => {
                      const childActive = pathname.startsWith(child.href);
                      const ChildIcon = child.icon;
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          onClick={onNavigate}
                          className={cn(
                            "relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                            childActive
                              ? "bg-teal-50 font-semibold text-teal-800"
                              : "text-slate-500 hover:bg-slate-100/80 hover:text-slate-900"
                          )}
                        >
                          {ChildIcon && (
                            <ChildIcon
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                childActive
                                  ? "text-primary"
                                  : "text-slate-400"
                              )}
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{child.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </nav>

      {/* Footer: user card + storefront link + logout */}
      <div
        className={cn(
          "border-t border-slate-200/70",
          collapsed ? "space-y-2 p-2" : "p-3"
        )}
      >
        {collapsed ? (
          <>
            <Link
              href="/"
              onClick={onNavigate}
              title="Về gian hàng"
              aria-label="Về gian hàng"
              className="mx-auto flex h-9 w-11 items-center justify-center rounded-xl border border-slate-200/80 text-slate-600 transition-colors hover:bg-slate-50 hover:text-primary"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className="mx-auto flex h-9 w-11 items-center justify-center rounded-xl text-rose-600 transition-colors hover:bg-rose-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        ) : (
          <>
            <div className="mb-2.5 flex items-center gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/75 p-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500/20 to-emerald-500/20 text-xs font-bold text-teal-800">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {user.fullName}
                  </p>
                  <Badge variant="default" className="shrink-0 px-1.5 py-0 text-[10px]">
                    {getUserRoleLabel(user.role)}
                  </Badge>
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  @{user.username}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 rounded-lg text-xs"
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
                className="h-8 rounded-lg text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                onClick={handleLogout}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Đăng xuất
              </Button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
