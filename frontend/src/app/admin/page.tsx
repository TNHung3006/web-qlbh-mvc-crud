"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CircleDollarSign,
  Package,
  ReceiptText,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import { apiClient, buildQueryString } from "@/lib/api-client";
import {
  formatDateTime,
  formatVnd,
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import { RevenueChart } from "@/components/admin/RevenueChart";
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
      {/* Header + range filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tổng quan kinh doanh
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Số liệu ghi nhận từ các đơn hàng đã hoàn tất (Online & POS).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {(
              [
                { id: "7d", label: "7 ngày" },
                { id: "30d", label: "30 ngày" },
                { id: "12m", label: "12 tháng" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  preset === opt.id
                    ? "bg-primary text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Button asChild size="sm" className="rounded-xl">
            <Link href="/admin/pos">
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              Mở POS
            </Link>
          </Button>
        </div>
      </div>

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
          <div
            className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
              showProfit ? "xl:grid-cols-5" : "xl:grid-cols-4"
            }`}
          >
            <Card className="rounded-2xl">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Doanh thu
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-primary">
                    <CircleDollarSign className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
                  {formatVnd(data.totalRevenue)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  TB {formatVnd(data.averageOrderValue)} / đơn
                </p>
              </CardContent>
            </Card>

            {showProfit && (
              <Card className="rounded-2xl">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Lợi nhuận gộp
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-accent">
                      <TrendingUp className="h-5 w-5" />
                    </div>
                  </div>
                  <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
                    {formatVnd(data.grossProfit ?? 0)}
                  </p>
                  <p className="mt-1 text-xs text-emerald-700">
                    Biên lợi nhuận:{" "}
                    {data.profitMarginPercent != null
                      ? `${data.profitMarginPercent.toFixed(1)}%`
                      : "0%"}
                  </p>
                </CardContent>
              </Card>
            )}

            <Card className="rounded-2xl">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Đơn hoàn tất
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <ReceiptText className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
                  {data.totalOrders}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Online: {data.onlineOrders} • POS: {data.posOrders}
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Giá trị đơn TB
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Package className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
                  {formatVnd(data.averageOrderValue)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tính trên đơn đã hoàn tất
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Sắp hết hàng
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
                  {data.lowStockCount}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  SKU ở dưới ngưỡng cảnh báo
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Chart + Top Products */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <Card className="rounded-2xl xl:col-span-8">
              <CardHeader>
                <CardTitle className="text-lg">
                  Biểu đồ Doanh thu {showProfit ? "& Lợi nhuận" : ""}
                </CardTitle>
                <CardDescription>
                  Thống kê theo {preset === "12m" ? "tháng" : "ngày"} của đơn hàng hoàn tất.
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
              <CardContent className="space-y-3">
                {data.topProducts.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Chưa có sản phẩm bán ra trong kỳ.
                  </p>
                ) : (
                  data.topProducts.slice(0, 6).map((item, idx) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {item.productName}
                          </p>
                          <p className="text-xs text-muted-foreground">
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
                  <CardTitle className="text-lg">Cảnh báo tồn kho thấp</CardTitle>
                  <CardDescription>
                    Sản phẩm cần nhập thêm sớm
                  </CardDescription>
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
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sản phẩm</TableHead>
                        <TableHead className="text-right">Tồn</TableHead>
                        <TableHead className="text-right">Ngưỡng</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.lowStockProducts.slice(0, 8).map((p) => (
                        <TableRow key={p.productId}>
                          <TableCell>
                            <p className="font-medium text-slate-900">
                              {p.name}
                            </p>
                            <p className="font-mono text-xs text-muted-foreground">
                              {p.sku}
                            </p>
                          </TableCell>
                          <TableCell className="text-right">
                            <Badge
                              variant={
                                p.stockQuantity <= 0 ? "destructive" : "warning"
                              }
                            >
                              {p.stockQuantity} {p.unitName}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground">
                            {p.lowStockThreshold}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-2xl xl:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg">Đơn hàng gần đây</CardTitle>
                  <CardDescription>
                    Các đơn mới phát sinh trên cả kênh Online & POS
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/orders">
                    Xem tất cả <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {data.recentOrders.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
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
                        const pBadge = getPaymentStatusBadge(order.paymentStatus);
                        return (
                          <TableRow key={order.id}>
                            <TableCell>
                              <p className="font-mono text-xs font-bold text-slate-900">
                                {order.orderCode}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {formatDateTime(order.createdAt)} • {order.channel}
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
