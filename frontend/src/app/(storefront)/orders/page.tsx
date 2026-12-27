"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  PackageOpen,
  ShoppingBag,
} from "lucide-react";
import { apiClient, buildQueryString } from "@/lib/api-client";
import {
  formatDateTime,
  formatVnd,
  getOrderStatusBadge,
  getPaymentMethodLabel,
  getPaymentStatusBadge,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import { PageTransition } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { PagedResult, SalesOrderDto } from "@/types/api";

export default function MyOrdersPage() {
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const [page, setPage] = React.useState(1);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["orders", "my", page],
    queryFn: () =>
      apiClient.get<PagedResult<SalesOrderDto>>(
        `/api/v1/orders/my${buildQueryString({ page, pageSize: 10 })}`
      ),
    enabled: Boolean(user && user.role === "Customer"),
  });

  if (!isInitialized) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <Skeleton className="h-8 w-56" />
        <div className="mt-6 space-y-4">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <ShoppingBag className="mx-auto h-10 w-10 text-primary" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Đăng nhập để xem đơn hàng của bạn
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Theo dõi trạng thái giao hàng, thanh toán VietQR/VNPay và tải hóa đơn PDF.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link href="/login?redirect=/orders">Đăng nhập ngay</Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (user.role !== "Customer") {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <h1 className="text-xl font-bold text-slate-900">
            Quản lý đơn hàng nhân viên
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Tài khoản nội bộ xem và xử lý toàn bộ đơn bán tại khu vực quản trị.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link href="/admin/orders">Mở Quản lý đơn hàng</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const orders = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  return (
    <PageTransition className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="fresh-mesh-bg mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Đơn hàng của tôi
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data ? `Tổng cộng ${data.totalCount} đơn hàng` : "Lịch sử mua hàng của bạn"}
          </p>
        </div>
        <Button asChild variant="outline" className="rounded-xl">
          <Link href="/products">Mua thêm đồ uống</Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <Card className="rounded-2xl p-8 text-center">
          <p className="text-sm text-rose-600">
            Không thể tải danh sách đơn hàng lúc này. Vui lòng thử lại sau.
          </p>
        </Card>
      ) : orders.length === 0 ? (
        <Card className="rounded-3xl p-12 text-center">
          <PackageOpen className="mx-auto h-12 w-12 text-slate-300" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            Bạn chưa có đơn hàng nào
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Khám phá hàng chục loại đồ uống giải khát với ưu đãi hấp dẫn ngay hôm nay.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link href="/products">Khám phá sản phẩm</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const orderBadge = getOrderStatusBadge(order.orderStatus);
            const paymentBadge = getPaymentStatusBadge(order.paymentStatus);
            const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);

            return (
              <Card
                key={order.id}
                className="rounded-2xl border-slate-200/80 transition-shadow hover:shadow-md"
              >
                <CardContent className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/orders/${encodeURIComponent(order.orderCode)}`}
                          className="font-mono text-base font-bold text-slate-900 hover:text-primary"
                        >
                          {order.orderCode}
                        </Link>
                        <Badge variant="outline">
                          {order.channel === "Online" ? "Đặt Online" : "Tại quầy POS"}
                        </Badge>
                        <Badge variant={orderBadge.variant}>
                          {orderBadge.label}
                        </Badge>
                        <Badge variant={paymentBadge.variant}>
                          {paymentBadge.label}
                        </Badge>
                      </div>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Đặt lúc {formatDateTime(order.createdAt)} •{" "}
                        {getPaymentMethodLabel(order.paymentMethod)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">Tổng thanh toán</p>
                      <p className="text-lg font-bold tabular-nums text-primary-hover">
                        {formatVnd(order.totalAmount)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 text-sm text-slate-600">
                      <p className="truncate">
                        {order.items
                          .slice(0, 3)
                          .map((i) => `${i.productNameSnapshot} ×${i.quantity}`)
                          .join(", ")}
                        {order.items.length > 3
                          ? ` và ${order.items.length - 3} món khác`
                          : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {itemCount} sản phẩm • Người nhận: {order.recipientName}
                      </p>
                    </div>

                    <Button asChild size="sm" variant="outline" className="rounded-xl">
                      <Link href={`/orders/${encodeURIComponent(order.orderCode)}`}>
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        Xem chi tiết
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Trước
              </Button>
              <span className="px-3 text-sm font-medium text-muted-foreground">
                Trang {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Sau
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </PageTransition>
  );
}
