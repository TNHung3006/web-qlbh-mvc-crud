"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface AdminBreadcrumbInfo {
  section: string;
  page: string;
}

const ADMIN_ROUTE_MAP: Record<string, AdminBreadcrumbInfo> = {
  "/admin": { section: "Quản trị", page: "Tổng quan kinh doanh" },
  "/admin/pos": { section: "Quản trị", page: "Bán tại quầy (POS)" },
  "/admin/orders": { section: "Quản trị", page: "Đơn bán hàng" },
  "/admin/products": { section: "Quản trị", page: "Sản phẩm" },
  "/admin/purchases": { section: "Nhập hàng & Kho", page: "Phiếu nhập hàng" },
  "/admin/inventory": { section: "Nhập hàng & Kho", page: "Nhật ký tồn kho" },
  "/admin/vouchers": { section: "Quản trị", page: "Khuyến mãi (Voucher)" },
  "/admin/catalog": { section: "Danh mục & Đối tác", page: "Danh mục & NCC" },
  "/admin/customers": { section: "Danh mục & Đối tác", page: "Khách hàng" },
  "/admin/staff": { section: "Danh mục & Đối tác", page: "Nhân viên" },
  "/admin/reports": { section: "Quản trị", page: "Báo cáo & Xuất file" },
};

export function getAdminBreadcrumb(pathname: string): AdminBreadcrumbInfo {
  const normalized = pathname.replace(/\/+$/, "") || "/admin";
  if (ADMIN_ROUTE_MAP[normalized]) {
    return ADMIN_ROUTE_MAP[normalized];
  }
  const matchedKey = Object.keys(ADMIN_ROUTE_MAP)
    .filter((key) => key !== "/admin" && normalized.startsWith(`${key}/`))
    .sort((a, b) => b.length - a.length)[0];

  if (matchedKey) {
    return ADMIN_ROUTE_MAP[matchedKey];
  }

  return { section: "Quản trị", page: "Không gian làm việc" };
}

export interface AdminPageHeaderProps {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function AdminPageHeader({
  title,
  description,
  badge,
  actions,
  className,
}: AdminPageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-4",
        className
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

export interface AdminFilterBarProps {
  children: React.ReactNode;
  className?: string;
}

export function AdminFilterBar({ children, className }: AdminFilterBarProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-4",
        className
      )}
    >
      {children}
    </div>
  );
}

export type KpiTone = "teal" | "orange" | "emerald" | "amber" | "rose" | "sky";

const KPI_TONE_STYLES: Record<
  KpiTone,
  { iconBg: string; accentBar: string }
> = {
  teal: {
    iconBg: "bg-teal-50 text-teal-700 ring-1 ring-teal-200/60",
    accentBar: "from-teal-500 to-cyan-400",
  },
  orange: {
    iconBg: "bg-orange-50 text-orange-600 ring-1 ring-orange-200/60",
    accentBar: "from-orange-500 to-amber-400",
  },
  emerald: {
    iconBg: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/60",
    accentBar: "from-emerald-500 to-teal-400",
  },
  amber: {
    iconBg: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/60",
    accentBar: "from-amber-500 to-yellow-400",
  },
  rose: {
    iconBg: "bg-rose-50 text-rose-600 ring-1 ring-rose-200/60",
    accentBar: "from-rose-500 to-pink-400",
  },
  sky: {
    iconBg: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/60",
    accentBar: "from-sky-500 to-cyan-400",
  },
};

export interface AdminKpiCardProps {
  label: string;
  value: React.ReactNode;
  helper?: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  tone?: KpiTone;
  className?: string;
}

export function AdminKpiCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = "teal",
  className,
}: AdminKpiCardProps) {
  const styles = KPI_TONE_STYLES[tone];

  return (
    <Card
      className={cn(
        "group relative overflow-hidden rounded-2xl border-slate-200/80 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-md hover:shadow-slate-900/[0.04]",
        className
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-85",
          styles.accentBar
        )}
      />
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </span>
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105",
              styles.iconBg
            )}
          >
            <Icon className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
          {value}
        </div>
        {helper && (
          <div className="mt-1 text-xs text-muted-foreground">{helper}</div>
        )}
      </CardContent>
    </Card>
  );
}

export interface AdminEmptyStateProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: AdminEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 px-6 py-14 text-center",
        className
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200/80">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-3.5 text-sm font-semibold text-slate-900">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export interface AdminTableSkeletonProps {
  rows?: number;
  cols?: number;
}

export function AdminTableSkeleton({
  rows = 6,
  cols = 5,
}: AdminTableSkeletonProps) {
  return (
    <div className="divide-y divide-slate-100 p-4">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div
          key={rIdx}
          className="grid gap-3 py-3"
          style={{
            gridTemplateColumns: `repeat(${Math.max(2, Math.min(cols, 7))}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: Math.max(2, Math.min(cols, 7)) }).map(
            (__, cIdx) => (
              <Skeleton
                key={cIdx}
                className={cn(
                  "h-4 rounded-md",
                  cIdx === 0 ? "w-4/5" : "w-3/5"
                )}
              />
            )
          )}
        </div>
      ))}
    </div>
  );
}

export interface AdminPaginationProps {
  page: number;
  totalPages: number;
  totalCount?: number;
  onPageChange: (next: number) => void;
}

export function AdminPagination({
  page,
  totalPages,
  totalCount,
  onPageChange,
}: AdminPaginationProps) {
  if (totalPages <= 1 && totalCount === undefined) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-4 py-3 text-xs text-muted-foreground">
      <span>
        Trang <strong className="text-slate-800 tabular-nums">{page}</strong> /{" "}
        <strong className="text-slate-800 tabular-nums">
          {Math.max(1, totalPages)}
        </strong>
        {totalCount !== undefined && (
          <>
            {" "}
            · Tổng{" "}
            <strong className="text-slate-800 tabular-nums">
              {totalCount}
            </strong>{" "}
            mục
          </>
        )}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="h-8 rounded-lg px-2.5 text-xs"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Trước
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="h-8 rounded-lg px-2.5 text-xs"
        >
          Sau
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
