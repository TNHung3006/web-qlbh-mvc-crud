"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CircleDollarSign,
  Package,
  ReceiptText,
  ShoppingCart,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { apiClient, buildQueryString } from "@/lib/api-client";
import {
  formatDateTime,
  formatVnd,
  getOrderStatusBadge,
  getPaymentStatusBadge,
  getUserRoleLabel,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { RevenueChart } from "@/components/admin/RevenueChart";
import {
  AdminKpiCard,
  AdminPageHeader,
} from "@/components/admin/AdminPrimitives";
import {
  AnimatedNumber,
  StaggerGrid,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DashboardReportDto } from "@/types/api";

type RangePreset = "7d" | "30d" | "12m";

function computeRangeParams(preset: RangePreset) {
  const to = new Date();
  const from = new Date(to);

  if (preset === "7d") {
    from.setDate(to.getDate() - 6);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      groupBy: "day",
    };
  }
  if (preset === "30d") {
    from.setDate(to.getDate() - 29);
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      groupBy: "day",
    };
  }
  from.setMonth(to.getMonth() - 11);
  from.setDate(1);
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    groupBy: "month",
  };
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [preset, setPreset] = React.useState<RangePreset>("30d");

  // Warehouse role does not have access to /reports/dashboard; redirect cleanly to /admin/inventory
  React.useEffect(() => {
    if (user?.role === "Warehouse") {
      router.replace("/admin/inventory");
    }
  }, [user, router]);

  const queryParams = React.useMemo(() => computeRangeParams(preset), [preset]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["reports", "dashboard", preset],
    queryFn: () =>
      apiClient.get<DashboardReportDto>(
        `/api/v1/reports/dashboard${buildQueryString(queryParams)}`
      ),
    enabled: Boolean(user && (user.role === "Admin" || user.role === "Cashier")),
  });

  if (user?.role === "Warehouse") {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        Đang chuyển tới trang Quản lý kho...
      </div>
    );
  }

  const showProfit = data?.grossProfit != null;

  return (
    <div className="space-y-6">
      {/* Fresh Glass Executive Welcome Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-teal-950 to-teal-800 p-5 text-white shadow-lg shadow-teal-950/15 sm:p-6">
        <div
          aria-hidden="true"
          className="animate-orb-pulse pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-teal-400/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-orange-400/20 blur-3xl"
        />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-0.5 text-[11px] font-semibold text-teal-100 backdrop-blur-sm">
              <Sparkles className="h-3 w-3 text-teal-300" aria-hidden="true" />
              {user ? getUserRoleLabel(user.role) : "Quản trị"} · Trung tâm điều hành
            </span>
            <h2 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">
              Xin chào, {user?.fullName ?? "Quản trị viên"}
            </h2>
            <p className="mt-1 text-xs text-teal-100/85 sm:text-sm">
              {data
                ? `Kỳ đang xem ghi nhận ${data.totalOrders} đơn hoàn tất · Doanh thu ${formatVnd(data.totalRevenue)}${data.lowStockCount > 0 ? ` · ${data.lowStockCount} sản phẩm sắp hết hàng` : ""}.`
                : "Theo dõi doanh thu, hiệu suất bán tại quầy và cảnh báo tồn kho theo thời gian thực."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              variant="accent"
              size="sm"
              className="btn-shimmer rounded-xl font-bold shadow-md shadow-orange-950/25"
            >
              <Link href="/admin/pos">
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                Mở POS bán nhanh
              </Link>
            </Button>
            {user?.role === "Admin" && (
              <Button
                asChild
                size="sm"
                variant="outline"
                className="rounded-xl border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20 hover:text-white"
              >
                <Link href="/admin/reports">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  Báo cáo &amp; Xuất file
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Header + animated range pill */}
      <AdminPageHeader
        title="Tổng quan kinh doanh"
        description="Số liệu ghi nhận từ các đơn hàng đã hoàn tất (Online & POS)."
        actions={
          <>
            <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-xs">
              {(
                [
                  { id: "7d", label: "7 ngày" },
                  { id: "30d", label: "30 ngày" },
                  { id: "12m", label: "12 tháng" },
                ] as const
              ).map((opt) => {
                const active = preset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreset(opt.id)}
                    className={cn(
                      "relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      active ? "text-white" : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="dashboard-range-pill"
                        transition={{
                          type: "spring",
                          stiffness: 440,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-lg bg-primary shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <Button asChild size="sm" className="rounded-xl">
              <Link href="/admin/pos">
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                Mở POS
              </Link>
            </Button>
          </>
        }
      />

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : isError || !data ? (
        <Card className="rounded-2xl p-8 text-center text-sm text-rose-600">
          Không thể tải dữ liệu báo cáo tổng quan. Vui lòng thử lại sau.
        </Card>
      ) : (
        <>
          {/* KPI Cards */}
          <StaggerGrid
            className={cn(
              "grid grid-cols-1 gap-4 sm:grid-cols-2",
              showProfit ? "xl:grid-cols-5" : "xl:grid-cols-4"
            )}
          >
            <StaggerItem>
              <AdminKpiCard
                label="Doanh thu"
                tone="teal"
                icon={CircleDollarSign}
                value={
                  <AnimatedNumber
                    value={data.totalRevenue}
                    formatter={(n) => formatVnd(Math.round(n))}
                  />
                }
                helper={`TB ${formatVnd(data.averageOrderValue)} / đơn`}
              />
            </StaggerItem>

            {showProfit && (
              <StaggerItem>
                <AdminKpiCard
                  label="Lợi nhuận gộp"
                  tone="orange"
                  icon={TrendingUp}
                  value={
                    <AnimatedNumber
                      value={data.grossProfit ?? 0}
                      formatter={(n) => formatVnd(Math.round(n))}
                    />
                  }
                  helper={
                    <span className="font-medium text-emerald-700">
                      Biên lợi nhuận:{" "}
                      {data.profitMarginPercent != null
                        ? `${data.profitMarginPercent.toFixed(1)}%`
                        : "0%"}
                    </span>
                  }
                />
              </StaggerItem>
            )}

            <StaggerItem>
              <AdminKpiCard
                label="Đơn hoàn tất"
                tone="sky"
                icon={ReceiptText}
                value={<AnimatedNumber value={data.totalOrders} />}
                helper={`Online: ${data.onlineOrders} • POS: ${data.posOrders}`}
              />
            </StaggerItem>

            <StaggerItem>
              <AdminKpiCard
                label="Giá trị đơn TB"
                tone="emerald"
                icon={Package}
                value={
                  <AnimatedNumber
                    value={data.averageOrderValue}
                    formatter={(n) => formatVnd(Math.round(n))}
                  />
                }
                helper="Tính trên đơn đã hoàn tất"
              />
            </StaggerItem>

            <StaggerItem>
              <AdminKpiCard
                label="Sắp hết hàng"
                tone={data.lowStockCount > 0 ? "amber" : "emerald"}
                icon={AlertTriangle}
                value={<AnimatedNumber value={data.lowStockCount} />}
                helper="SKU ở dưới ngưỡng cảnh báo"
              />
            </StaggerItem>
          </StaggerGrid>

          {/* Chart + Top Products */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <Card className="rounded-2xl xl:col-span-8">
              <CardHeader>
                <CardTitle className="text-lg">
                  Biểu đồ Doanh thu {showProfit ? "& Lợi nhuận" : ""}
                </CardTitle>
                <CardDescription>
                  Thống kê theo {preset === "12m" ? "tháng" : "ngày"} của đơn
                  hàng hoàn tất.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RevenueChart data={data.timeSeries} showProfit={showProfit} />
              </CardContent>
            </Card>

            <Card className="rounded-2xl xl:col-span-4">
              <CardHeader>
                <CardTitle className="text-lg">Top sản phẩm bán chạy</CardTitle>
                <CardDescription>
                  Xếp hạng theo sản lượng bán trong kỳ
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.topProducts.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Chưa có sản phẩm bán ra trong kỳ.
                  </p>
                ) : (
                  data.topProducts.slice(0, 6).map((item, idx) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 transition-colors hover:border-teal-200/70 hover:bg-teal-50/35"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                            idx === 0
                              ? "bg-amber-100 text-amber-800"
                              : idx === 1
                              ? "bg-slate-200 text-slate-700"
                              : idx === 2
                              ? "bg-orange-100 text-orange-800"
                              : "bg-teal-50 text-teal-700"
                          )}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {item.productName}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            Đã bán {item.quantitySold} {item.unitName}
                          </p>
                        </div>
                      </div>
                      <p className="shrink-0 text-sm font-bold tabular-nums text-primary-hover">
                        {formatVnd(item.revenue)}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Low Stock & Recent Orders */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <Card className="rounded-2xl xl:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg">
                    Cảnh báo tồn kho thấp
                  </CardTitle>
                  <CardDescription>Sản phẩm cần nhập thêm sớm</CardDescription>
                </div>
                {user?.role === "Admin" && (
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/admin/purchases">
                      Nhập hàng <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {data.lowStockProducts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Tất cả sản phẩm đều còn tồn kho an toàn.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.lowStockProducts.slice(0, 8).map((p) => {
                      const threshold = Math.max(1, p.lowStockThreshold);
                      const ratio = Math.min(
                        100,
                        Math.round((Math.max(0, p.stockQuantity) / threshold) * 100)
                      );
                      const barTone =
                        p.stockQuantity <= 0
                          ? "bg-rose-500"
                          : ratio <= 45
                          ? "bg-orange-500"
                          : "bg-amber-400";

                      return (
                        <div
                          key={p.productId}
                          className="rounded-xl border border-slate-100 bg-slate-50/60 p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {p.name}
                              </p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {p.sku} · Ngưỡng {p.lowStockThreshold}
                              </p>
                            </div>
                            <Badge
                              variant={
                                p.stockQuantity <= 0 ? "destructive" : "warning"
                              }
                              className="shrink-0 tabular-nums"
                            >
                              {p.stockQuantity} {p.unitName}
                            </Badge>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all duration-300",
                                barTone
                              )}
                              style={{ width: `${Math.max(4, ratio)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-2xl xl:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg">Đơn hàng gần đây</CardTitle>
                  <CardDescription>
                    Các đơn mới phát sinh trên cả kênh Online &amp; POS
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/orders">
                    Xem tất cả <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {data.recentOrders.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Chưa có đơn hàng nào.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mã đơn</TableHead>
                        <TableHead>Khách hàng</TableHead>
                        <TableHead>Trạng thái</TableHead>
                        <TableHead className="text-right">Tổng tiền</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.recentOrders.slice(0, 8).map((order) => {
                        const oBadge = getOrderStatusBadge(order.orderStatus);
                        const pBadge = getPaymentStatusBadge(
                          order.paymentStatus
                        );
                        return (
                          <TableRow key={order.id}>
                            <TableCell>
                              <p className="font-mono text-xs font-bold text-slate-900">
                                {order.orderCode}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {formatDateTime(order.createdAt)} •{" "}
                                {order.channel}
                              </p>
                            </TableCell>
                            <TableCell className="text-sm font-medium">
                              {order.recipientName}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1">
                                <Badge variant={oBadge.variant}>
                                  {oBadge.label}
                                </Badge>
                                <Badge variant={pBadge.variant}>
                                  {pBadge.label}
                                </Badge>
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-bold tabular-nums text-slate-900">
                              {formatVnd(order.totalAmount)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
