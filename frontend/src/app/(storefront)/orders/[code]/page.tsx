"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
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
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  SalesOrderDto,
  VietQrInfoDto,
  VnpayCreateResultDto,
} from "@/types/api";

function useCountdown(expiresAt?: string | null) {
  const [remainingSeconds, setRemainingSeconds] = React.useState<number | null>(
    null
  );

  React.useEffect(() => {
    if (!expiresAt) {
      setRemainingSeconds(null);
      return;
    }

    const targetMs = new Date(expiresAt).getTime();
    if (Number.isNaN(targetMs)) {
      setRemainingSeconds(null);
      return;
    }

    const update = () => {
      const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setRemainingSeconds(diff);
    };

    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  if (remainingSeconds === null) return null;
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  return {
    remainingSeconds,
    formatted: `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
    isExpired: remainingSeconds <= 0,
  };
}

function OrderDetailContent() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const code = Array.isArray(params?.code) ? params.code[0] : params?.code ?? "";
  const paymentCallbackStatus = searchParams.get("payment");

  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState("");
  const [isCancelling, setIsCancelling] = React.useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = React.useState(false);
  const [isRetryingVnpay, setIsRetryingVnpay] = React.useState(false);

  const {
    data: order,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["orders", "detail", code],
    queryFn: () =>
      apiClient.get<SalesOrderDto>(`/api/v1/orders/${encodeURIComponent(code)}`),
    enabled: Boolean(user && code),
  });

  const shouldLoadVietQr = Boolean(
    order &&
      order.paymentMethod === "VietQR" &&
      order.paymentStatus === "Pending" &&
      (order.orderStatus === "Pending" || order.orderStatus === "Confirmed")
  );

  const { data: vietQr } = useQuery({
    queryKey: ["payments", "vietqr", code],
    queryFn: () =>
      apiClient.get<VietQrInfoDto>(
        `/api/v1/payments/vietqr/${encodeURIComponent(code)}`
      ),
    enabled: shouldLoadVietQr,
  });

  const countdown = useCountdown(order?.paymentExpiresAt);

  const handleDownloadInvoice = async () => {
    if (!order) return;
    setIsDownloadingPdf(true);
    try {
      const { blob, filename } = await apiClient.downloadBlob(
        `/api/v1/orders/${order.id}/invoice-pdf`,
        `HoaDon-${order.orderCode}.pdf`
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Đã tải xuống hóa đơn PDF.");
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể tải hóa đơn PDF."
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleRetryVnpay = async () => {
    if (!order) return;
    setIsRetryingVnpay(true);
    try {
      const res = await apiClient.post<VnpayCreateResultDto>(
        `/api/v1/payments/vnpay-create/${encodeURIComponent(order.orderCode)}`
      );
      if (res.paymentUrl.startsWith("http")) {
        window.location.href = res.paymentUrl;
      } else {
        router.push(res.paymentUrl);
      }
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Không thể khởi tạo thanh toán VNPay."
      );
      setIsRetryingVnpay(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    setIsCancelling(true);
    try {
      await apiClient.post<SalesOrderDto>(`/api/v1/orders/${order.id}/cancel`, {
        reason: cancelReason.trim() || "Khách hàng yêu cầu hủy đơn",
      });
      toast.success("Đã hủy đơn hàng và hoàn tồn kho.");
      setCancelOpen(false);
      setCancelReason("");
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      await refetch();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể hủy đơn hàng."
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Đã sao chép ${label}`);
    } catch {
      toast.error("Không thể sao chép tự động.");
    }
  };

  if (!isInitialized || isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="mt-4 h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <h1 className="text-xl font-bold text-slate-900">
            Vui lòng đăng nhập để xem chi tiết đơn hàng
          </h1>
          <Button asChild className="mt-6 rounded-xl">
            <Link href={`/login?redirect=${encodeURIComponent(`/orders/${code}`)}`}>
              Đăng nhập
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <XCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Không tìm thấy đơn hàng
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Đơn hàng không tồn tại hoặc bạn không có quyền truy cập đơn hàng này.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link href="/orders">Về danh sách đơn hàng</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const orderBadge = getOrderStatusBadge(order.orderStatus);
  const paymentBadge = getPaymentStatusBadge(order.paymentStatus);
  const canCustomerCancel = order.orderStatus === "Pending";
  const canRetryVnpay =
    order.paymentMethod === "VNPay" &&
    order.paymentStatus === "Pending" &&
    (order.orderStatus === "Pending" || order.orderStatus === "Confirmed") &&
    !(countdown?.isExpired ?? false);

  const timelineSteps = [
    { key: "Pending", label: "Chờ xác nhận" },
    { key: "Confirmed", label: "Đã xác nhận" },
    { key: "Packing", label: "Đang đóng gói" },
    { key: "Shipping", label: "Đang giao hàng" },
    { key: "Completed", label: "Hoàn tất" },
  ] as const;
  const activeStepIndex = timelineSteps.findIndex(
    (s) => s.key === order.orderStatus
  );

  return (
    <PageTransition className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="fresh-mesh-bg mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại đơn hàng của tôi
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-bold text-slate-900">
              {order.orderCode}
            </h1>
            <Badge variant={orderBadge.variant}>{orderBadge.label}</Badge>
            <Badge variant={paymentBadge.variant}>{paymentBadge.label}</Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Đặt lúc {formatDateTime(order.createdAt)} •{" "}
            {getPaymentMethodLabel(order.paymentMethod)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl"
            onClick={() => refetch()}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Làm mới
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl"
            onClick={handleDownloadInvoice}
            disabled={isDownloadingPdf}
          >
            {isDownloadingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            Tải hóa đơn PDF
          </Button>
          {canCustomerCancel && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="rounded-xl"
              onClick={() => setCancelOpen(true)}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Hủy đơn hàng
            </Button>
          )}
        </div>
      </div>

      {/* Order progress timeline */}
      {order.orderStatus === "Cancelled" ? (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3.5 text-sm font-medium text-rose-800">
          <XCircle className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
          Đơn hàng này đã bị hủy. Tồn kho đã được hoàn lại tự động.
        </div>
      ) : (
        <Card className="mb-6 rounded-2xl border-slate-200/80 bg-white p-4 sm:p-5">
          <ol
            aria-label="Tiến trình đơn hàng"
            className="grid grid-cols-5 gap-2"
          >
            {timelineSteps.map((step, idx) => {
              const reached = activeStepIndex >= idx;
              const isCurrent = activeStepIndex === idx;
              return (
                <li
                  key={step.key}
                  className="relative flex flex-col items-center text-center"
                >
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute right-1/2 top-3.5 -z-0 h-0.5 w-full ${
                        reached ? "bg-primary" : "bg-slate-200"
                      }`}
                    />
                  )}
                  <span
                    className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all ${
                      isCurrent
                        ? "bg-primary text-white ring-4 ring-teal-100"
                        : reached
                        ? "bg-emerald-500 text-white"
                        : "border border-slate-200 bg-white text-slate-400"
                    }`}
                  >
                    {reached && !isCurrent ? "✓" : idx + 1}
                  </span>
                  <span
                    className={`mt-2 text-[11px] leading-tight sm:text-xs ${
                      isCurrent
                        ? "font-bold text-slate-900"
                        : reached
                        ? "font-semibold text-emerald-700"
                        : "text-muted-foreground"
                    }`}
                  >
                    {step.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      {/* VNPay callback feedback banner */}
      {paymentCallbackStatus === "success" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          Thanh toán trực tuyến thành công! Đơn hàng của bạn đã được xác nhận thanh toán.
        </div>
      )}
      {paymentCallbackStatus === "failed" && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          Giao dịch thanh toán chưa hoàn tất hoặc đã bị hủy. Bạn có thể thử thanh toán lại trước khi hết hạn.
        </div>
      )}

      {/* VietQR Payment Card */}
      {shouldLoadVietQr && vietQr && (
        <Card className="mb-6 overflow-hidden rounded-2xl border-primary/30 bg-gradient-to-br from-teal-50/60 to-white">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-lg text-slate-900">
                <QrCode className="h-5 w-5 text-primary" aria-hidden="true" />
                Chuyển khoản nhanh VietQR
              </CardTitle>
              {countdown && (
                <Badge
                  variant={countdown.isExpired ? "destructive" : "warning"}
                  className="gap-1.5 px-3 py-1 text-xs font-semibold"
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {countdown.isExpired
                    ? "Đã hết hạn thanh toán"
                    : `Còn lại ${countdown.formatted}`}
                </Badge>
              )}
            </div>
            <CardDescription>
              Mở ứng dụng ngân hàng và quét mã QR bên dưới. Nội dung chuyển khoản và số tiền đã được điền sẵn chính xác.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
              <div className="flex justify-center md:col-span-5">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <img
                    src={vietQr.qrUrl}
                    alt={`Mã VietQR cho đơn hàng ${vietQr.orderCode}`}
                    className="h-60 w-60 object-contain"
                  />
                </div>
              </div>
              <div className="space-y-3 text-sm md:col-span-7">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <span className="text-muted-foreground">Ngân hàng</span>
                  <span className="font-semibold text-slate-900">
                    {vietQr.bankId}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <span className="text-muted-foreground">Số tài khoản</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {vietQr.accountNo}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() =>
                        handleCopyText(vietQr.accountNo, "số tài khoản")
                      }
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <span className="text-muted-foreground">Chủ tài khoản</span>
                  <span className="font-semibold text-slate-900">
                    {vietQr.accountName}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <span className="text-muted-foreground">Số tiền</span>
                  <span className="text-base font-bold tabular-nums text-primary-hover">
                    {formatVnd(vietQr.amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <span className="text-muted-foreground">Nội dung CK</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-primary">
                      {vietQr.orderCode}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() =>
                        handleCopyText(vietQr.orderCode, "nội dung chuyển khoản")
                      }
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* VNPay pending retry box */}
      {canRetryVnpay && (
        <Card className="mb-6 rounded-2xl border-amber-200 bg-amber-50/70">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-amber-700" />
                <h2 className="font-semibold text-amber-950">
                  Đơn hàng đang chờ thanh toán VNPay
                </h2>
              </div>
              <p className="text-sm text-amber-900/80">
                {countdown
                  ? `Vui lòng hoàn tất thanh toán trong ${countdown.formatted} trước khi đơn tự động hủy.`
                  : "Nhấn nút bên cạnh để mở cổng thanh toán VNPay."}
              </p>
            </div>
            <Button
              type="button"
              className="rounded-xl"
              onClick={handleRetryVnpay}
              disabled={isRetryingVnpay}
            >
              {isRetryingVnpay ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              Thanh toán VNPay ngay
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="rounded-2xl lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-lg">Sản phẩm trong đơn</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {item.productNameSnapshot}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatVnd(item.unitPriceSnapshot)} / {item.unitNameSnapshot} ×{" "}
                    {item.quantity}
                  </p>
                </div>
                <p className="shrink-0 font-bold tabular-nums text-slate-900">
                  {formatVnd(item.lineTotal)}
                </p>
              </div>
            ))}

            <Separator className="my-4" />

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tạm tính</span>
                <span className="font-medium tabular-nums">
                  {formatVnd(order.subtotal)}
                </span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    Giảm giá{" "}
                    {order.voucherCodeSnapshot
                      ? `(${order.voucherCodeSnapshot})`
                      : ""}
                  </span>
                  <span className="font-semibold tabular-nums">
                    -{formatVnd(order.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Phí giao hàng</span>
                <span className="font-medium tabular-nums">
                  {order.shippingFee === 0
                    ? "Miễn phí"
                    : formatVnd(order.shippingFee)}
                </span>
              </div>
              <Separator />
              <div className="flex justify-between pt-1 text-base font-bold">
                <span>Tổng cộng</span>
                <span className="text-xl tabular-nums text-primary-hover">
                  {formatVnd(order.totalAmount)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-5">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="h-5 w-5 text-primary" aria-hidden="true" />
                Thông tin nhận hàng
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Người nhận</p>
                <p className="font-semibold text-slate-900">
                  {order.recipientName}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Số điện thoại</p>
                <p className="font-medium text-slate-800">
                  {order.recipientPhone}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Địa chỉ giao hàng</p>
                <p className="text-slate-700">
                  {[order.shippingAddress, order.wardName, order.provinceName]
                    .filter(Boolean)
                    .join(", ") || "Mua trực tiếp tại cửa hàng"}
                </p>
              </div>
              {order.note && (
                <div>
                  <p className="text-xs text-muted-foreground">Ghi chú</p>
                  <p className="text-slate-700">{order.note}</p>
                </div>
              )}
              {order.cancelReason && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <strong>Lý do hủy / hoàn:</strong> {order.cancelReason}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg">Thông tin thanh toán</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Phương thức</span>
                <span className="font-medium">
                  {getPaymentMethodLabel(order.paymentMethod)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Trạng thái</span>
                <Badge variant={paymentBadge.variant}>
                  {paymentBadge.label}
                </Badge>
              </div>
              {order.paidAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Thanh toán lúc</span>
                  <span className="font-medium">
                    {formatDateTime(order.paidAt)}
                  </span>
                </div>
              )}
              {order.paymentTransactionRef && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Mã giao dịch</span>
                  <span className="font-mono text-xs font-semibold">
                    {order.paymentTransactionRef}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Cancel Order Confirmation Modal */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận hủy đơn hàng {order.orderCode}</DialogTitle>
            <DialogDescription>
              Bạn chỉ có thể hủy đơn khi đơn đang ở trạng thái Chờ xác nhận. Hệ thống sẽ hoàn tồn kho ngay sau khi hủy.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="cancelReason">Lý do hủy đơn (không bắt buộc)</Label>
            <Textarea
              id="cancelReason"
              rows={3}
              placeholder="VD: Đổi ý, muốn đặt thêm sản phẩm..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancelOpen(false)}
              disabled={isCancelling}
            >
              Đóng
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleCancelOrder}
              disabled={isCancelling}
            >
              {isCancelling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Xác nhận hủy đơn"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}

export default function OrderDetailPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-muted-foreground">
          Đang tải chi tiết đơn hàng...
        </div>
      }
    >
      <OrderDetailContent />
    </React.Suspense>
  );
}
