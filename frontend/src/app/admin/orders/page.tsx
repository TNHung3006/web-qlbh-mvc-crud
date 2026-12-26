"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Printer,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";
import {
  formatDateTime,
  formatVnd,
  getOrderStatusBadge,
  getPaymentMethodLabel,
  getPaymentStatusBadge,
} from "@/lib/format";
import {
  canConfirmVietQrPayment,
  canRefundOrder,
  getAllowedNextOrderStatuses,
} from "@/lib/order-transitions";
import { useAuthStore } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  OrderStatus,
  PagedResult,
  PaymentStatus,
  SalesChannel,
  SalesOrderDto,
} from "@/types/api";

export default function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [orderStatus, setOrderStatus] = React.useState<OrderStatus | "">("");
  const [paymentStatus, setPaymentStatus] = React.useState<PaymentStatus | "">(
    ""
  );
  const [channel, setChannel] = React.useState<SalesChannel | "">("");
  const [page, setPage] = React.useState(1);

  const [selectedOrder, setSelectedOrder] = React.useState<SalesOrderDto | null>(
    null
  );
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [confirmTxRef, setConfirmTxRef] = React.useState("");
  const [refundOpen, setRefundOpen] = React.useState(false);
  const [refundReason, setRefundReason] = React.useState("");
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState("");

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: [
      "admin",
      "orders",
      debouncedSearch,
      orderStatus,
      paymentStatus,
      channel,
      page,
    ],
    queryFn: () =>
      apiClient.get<PagedResult<SalesOrderDto>>(
        `/api/v1/admin/orders${buildQueryString({
          search: debouncedSearch || undefined,
          orderStatus: orderStatus || undefined,
          paymentStatus: paymentStatus || undefined,
          channel: channel || undefined,
          page,
          pageSize: 15,
        })}`
      ),
  });

  const orders = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  const refreshSelectedAndList = async (updated: SalesOrderDto) => {
    setSelectedOrder(updated);
    await queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
    await queryClient.invalidateQueries({ queryKey: ["reports"] });
  };

  const handleTransitionStatus = async (
    order: SalesOrderDto,
    nextStatus: OrderStatus,
    reason?: string
  ) => {
    setBusyAction(`status:${nextStatus}`);
    try {
      const updated = await apiClient.patch<SalesOrderDto>(
        `/api/v1/admin/orders/${order.id}/status`,
        {
          status: nextStatus,
          cancelReason: reason?.trim() || null,
        }
      );
      toast.success(
        `Đã chuyển đơn ${order.orderCode} sang "${getOrderStatusBadge(nextStatus).label}".`
      );
      setCancelOpen(false);
      setCancelReason("");
      await refreshSelectedAndList(updated);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Không thể cập nhật trạng thái đơn."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmPayment = async (order: SalesOrderDto) => {
    setBusyAction("confirm-payment");
    try {
      const updated = await apiClient.post<SalesOrderDto>(
        `/api/v1/admin/orders/${order.id}/confirm-payment`,
        { transactionRef: confirmTxRef.trim() || null }
      );
      toast.success(`Đã xác nhận thanh toán cho đơn ${order.orderCode}.`);
      setConfirmTxRef("");
      await refreshSelectedAndList(updated);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Không thể xác nhận thanh toán."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefund = async () => {
    if (!selectedOrder) return;
    if (!refundReason.trim()) {
      toast.error("Vui lòng nhập lý do hoàn tiền.");
      return;
    }

    setBusyAction("refund");
    try {
      const updated = await apiClient.post<SalesOrderDto>(
        `/api/v1/admin/orders/${selectedOrder.id}/refund`,
        { reason: refundReason.trim() }
      );
      toast.success(
        `Đã hoàn tiền & hoàn tồn kho đơn ${selectedOrder.orderCode}.`
      );
      setRefundOpen(false);
      setRefundReason("");
      await refreshSelectedAndList(updated);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể hoàn tiền đơn hàng."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrintPdf = (orderId: number) => {
    window.open(
      `/api/v1/orders/${orderId}/invoice-pdf`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Quản lý đơn bán hàng
          </h1>
          <p className="text-sm text-muted-foreground">
            Hợp nhất đơn Online & POS, xem chi tiết món, xác nhận VietQR và in hóa đơn PDF.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-xl"
          onClick={() => refetch()}
        >
          Làm mới
        </Button>
      </div>

      {/* Filters */}
      <Card className="rounded-2xl">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã đơn, tên hoặc SĐT khách..."
              className="pl-9"
            />
          </div>

          <select
            aria-label="Lọc kênh bán"
            className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
            value={channel}
            onChange={(e) => {
              setChannel(e.target.value as SalesChannel | "");
              setPage(1);
            }}
          >
            <option value="">Tất cả kênh</option>
            <option value="Online">Đặt Online</option>
            <option value="POS">Tại quầy POS</option>
          </select>

          <select
            aria-label="Lọc trạng thái đơn"
            className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
            value={orderStatus}
            onChange={(e) => {
              setOrderStatus(e.target.value as OrderStatus | "");
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái đơn</option>
            <option value="Pending">Chờ xác nhận</option>
            <option value="Confirmed">Đã xác nhận</option>
            <option value="Packing">Đang đóng gói</option>
            <option value="Shipping">Đang giao</option>
            <option value="Completed">Hoàn tất</option>
            <option value="Cancelled">Đã hủy</option>
          </select>

          <select
            aria-label="Lọc trạng thái thanh toán"
            className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value as PaymentStatus | "");
              setPage(1);
            }}
          >
            <option value="">Tất cả thanh toán</option>
            <option value="Pending">Chưa thanh toán</option>
            <option value="Paid">Đã thanh toán</option>
            <option value="Failed">Thanh toán lỗi</option>
            <option value="Refunded">Đã hoàn tiền</option>
          </select>
        </CardContent>
      </Card>

      {/* Orders Table */}
      <Card className="rounded-2xl">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              Không có đơn hàng nào khớp bộ lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã đơn / Ngày</TableHead>
                    <TableHead>Kênh</TableHead>
                    <TableHead>Khách hàng</TableHead>
                    <TableHead>Thanh toán</TableHead>
                    <TableHead>Trạng thái đơn</TableHead>
                    <TableHead className="text-right">Tổng tiền</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order) => {
                    const oBadge = getOrderStatusBadge(order.orderStatus);
                    const pBadge = getPaymentStatusBadge(order.paymentStatus);
                    return (
                      <TableRow key={order.id}>
                        <TableCell>
                          <p className="font-mono text-xs font-bold text-slate-900">
                            {order.orderCode}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTime(order.createdAt)}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {order.channel === "Online" ? "Online" : "POS"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium text-slate-900">
                            {order.recipientName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {order.recipientPhone}
                          </p>
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-medium text-slate-700">
                            {order.paymentMethod}
                          </p>
                          <Badge variant={pBadge.variant} className="mt-0.5">
                            {pBadge.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={oBadge.variant}>{oBadge.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums text-slate-900">
                          {formatVnd(order.totalAmount)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-lg text-xs"
                              onClick={() => setSelectedOrder(order)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Chi tiết
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 rounded-lg"
                              onClick={() => handlePrintPdf(order.id)}
                              title="In hóa đơn PDF"
                              aria-label="In hóa đơn PDF"
                            >
                              <Printer className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Tổng {data?.totalCount ?? 0} đơn hàng
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Trước
            </Button>
            <span className="text-xs font-medium">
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
        </div>
      )}

      {/* Order Detail Sheet */}
      <Sheet
        open={Boolean(selectedOrder)}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {selectedOrder && (() => {
            const oBadge = getOrderStatusBadge(selectedOrder.orderStatus);
            const pBadge = getPaymentStatusBadge(selectedOrder.paymentStatus);
            const nextStatuses = getAllowedNextOrderStatuses(
              selectedOrder.orderStatus,
              selectedOrder.paymentMethod,
              selectedOrder.paymentStatus
            );
            const canConfirm = canConfirmVietQrPayment(
              selectedOrder.paymentMethod,
              selectedOrder.paymentStatus,
              selectedOrder.orderStatus
            );
            const canRefund = canRefundOrder(
              user?.role,
              selectedOrder.orderStatus,
              selectedOrder.paymentStatus
            );

            return (
              <>
                <SheetHeader>
                  <SheetTitle className="flex flex-wrap items-center gap-2 font-mono">
                    {selectedOrder.orderCode}
                    <Badge variant={oBadge.variant}>{oBadge.label}</Badge>
                    <Badge variant={pBadge.variant}>{pBadge.label}</Badge>
                  </SheetTitle>
                  <SheetDescription>
                    Tạo lúc {formatDateTime(selectedOrder.createdAt)} • Kênh{" "}
                    {selectedOrder.channel} •{" "}
                    {getPaymentMethodLabel(selectedOrder.paymentMethod)}
                  </SheetDescription>
                </SheetHeader>

                <div className="mt-5 space-y-5 text-sm">
                  {/* Customer info */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                    <p className="font-semibold text-slate-900">
                      {selectedOrder.recipientName} — {selectedOrder.recipientPhone}
                    </p>
                    <p className="text-xs text-slate-600">
                      {[
                        selectedOrder.shippingAddress,
                        selectedOrder.wardName,
                        selectedOrder.provinceName,
                      ]
                        .filter(Boolean)
                        .join(", ") || "Mua trực tiếp tại quầy POS"}
                    </p>
                    {selectedOrder.note && (
                      <p className="text-xs italic text-slate-500">
                        Ghi chú: {selectedOrder.note}
                      </p>
                    )}
                    {selectedOrder.cancelReason && (
                      <p className="text-xs font-medium text-rose-600">
                        Lý do hủy/hoàn: {selectedOrder.cancelReason}
                      </p>
                    )}
                  </div>

                  {/* VietQR manual confirmation */}
                  {canConfirm && (
                    <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 space-y-2.5">
                      <p className="text-xs font-semibold text-teal-900">
                        Xác nhận đã nhận chuyển khoản VietQR
                      </p>
                      <div className="flex gap-2">
                        <Input
                          value={confirmTxRef}
                          onChange={(e) => setConfirmTxRef(e.target.value)}
                          placeholder="Mã giao dịch ngân hàng (tùy chọn)"
                          className="h-9 bg-white text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyAction !== null}
                          onClick={() => handleConfirmPayment(selectedOrder)}
                        >
                          {busyAction === "confirm-payment" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                          Đã nhận tiền
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Status transitions */}
                  {nextStatuses.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Cập nhật trạng thái đơn
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {nextStatuses.map((target) => {
                          const isCancel = target === "Cancelled";
                          return (
                            <Button
                              key={target}
                              type="button"
                              size="sm"
                              variant={isCancel ? "destructive" : "default"}
                              className="rounded-xl"
                              disabled={busyAction !== null}
                              onClick={() => {
                                if (isCancel) {
                                  setCancelOpen(true);
                                } else {
                                  handleTransitionStatus(selectedOrder, target);
                                }
                              }}
                            >
                              {busyAction === `status:${target}` && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              {isCancel
                                ? "Hủy đơn hàng"
                                : `Chuyển sang: ${getOrderStatusBadge(target).label}`}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Line items */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Danh sách sản phẩm ({selectedOrder.items.length})
                    </p>
                    <div className="space-y-2">
                      {selectedOrder.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900">
                              {item.productNameSnapshot}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatVnd(item.unitPriceSnapshot)} /{" "}
                              {item.unitNameSnapshot} × {item.quantity}
                            </p>
                          </div>
                          <p className="font-bold tabular-nums">
                            {formatVnd(item.lineTotal)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <Separator />

                  {/* Totals */}
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Tạm tính</span>
                      <span className="tabular-nums">
                        {formatVnd(selectedOrder.subtotal)}
                      </span>
                    </div>
                    {selectedOrder.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>
                          Giảm giá{" "}
                          {selectedOrder.voucherCodeSnapshot
                            ? `(${selectedOrder.voucherCodeSnapshot})`
                            : ""}
                        </span>
                        <span className="tabular-nums">
                          -{formatVnd(selectedOrder.discountAmount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Phí vận chuyển</span>
                      <span className="tabular-nums">
                        {formatVnd(selectedOrder.shippingFee)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 text-base font-bold">
                      <span>Tổng cộng</span>
                      <span className="tabular-nums text-primary-hover">
                        {formatVnd(selectedOrder.totalAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Action footer */}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl"
                      onClick={() => handlePrintPdf(selectedOrder.id)}
                    >
                      <Printer className="h-4 w-4" />
                      In hóa đơn PDF
                    </Button>
                    {canRefund && (
                      <Button
                        type="button"
                        variant="destructive"
                        className="rounded-xl"
                        onClick={() => setRefundOpen(true)}
                      >
                        <RotateCcw className="h-4 w-4" />
                        Hoàn tiền & Hoàn kho
                      </Button>
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </SheetContent>
      </Sheet>

      {/* Cancel modal */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hủy đơn hàng {selectedOrder?.orderCode}</DialogTitle>
            <DialogDescription>
              Đơn sẽ chuyển sang Đã hủy và tự động hoàn lại tồn kho sản phẩm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="adminCancelReason">Lý do hủy đơn</Label>
            <Textarea
              id="adminCancelReason"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Nhập lý do hủy..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Đóng
            </Button>
            <Button
              variant="destructive"
              disabled={busyAction !== null}
              onClick={() =>
                selectedOrder &&
                handleTransitionStatus(selectedOrder, "Cancelled", cancelReason)
              }
            >
              Xác nhận hủy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Refund modal (Admin only) */}
      <Dialog open={refundOpen} onOpenChange={setRefundOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hoàn tiền đơn {selectedOrder?.orderCode}</DialogTitle>
            <DialogDescription>
              Hành động chỉ dành cho Quản trị viên: hoàn tiền giao dịch đã thanh toán và hoàn kho sản phẩm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="refundReason">Lý do hoàn tiền *</Label>
            <Textarea
              id="refundReason"
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="VD: Khách đổi trả sản phẩm lỗi, hoàn tiền chuyển khoản..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundOpen(false)}>
              Đóng
            </Button>
            <Button
              variant="destructive"
              disabled={busyAction !== null}
              onClick={handleRefund}
            >
              {busyAction === "refund" && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Xác nhận hoàn tiền
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
