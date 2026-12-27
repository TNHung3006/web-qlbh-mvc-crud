"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { PageTransition } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { VnpayMockSignResultDto } from "@/types/api";

function VnpayMockContent() {
  const searchParams = useSearchParams();
  const orderCode = searchParams.get("orderCode") ?? "";
  const rawAmount = Number(searchParams.get("amount") ?? "0");
  const amount = Number.isFinite(rawAmount) ? rawAmount : 0;

  const [submitting, setSubmitting] = React.useState<"success" | "cancel" | null>(
    null
  );
  const [error, setError] = React.useState<string | null>(null);

  const handleSimulate = async (success: boolean) => {
    if (!orderCode) {
      setError("Thiếu mã đơn hàng.");
      return;
    }

    setError(null);
    setSubmitting(success ? "success" : "cancel");
    try {
      const signed = await apiClient.post<VnpayMockSignResultDto>(
        "/api/v1/payments/vnpay-mock-sign",
        {
          orderCode,
          success,
          responseCode: success ? "00" : "24",
          transactionStatus: success ? "00" : "02",
        }
      );

      // Redirect browser to backend /api/v1/payments/vnpay-return (proxied same-origin),
      // which verifies HMAC-SHA512, updates PaymentStatus, and redirects back to /orders/{code}?payment=...
      window.location.href = signed.callbackUrl;
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Không thể ký giả lập giao dịch VNPay.";
      setError(message);
      toast.error(message);
      setSubmitting(null);
    }
  };

  if (!orderCode) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Thiếu thông tin giao dịch
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Không tìm thấy mã đơn hàng để xử lý thanh toán VNPay.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link href="/orders">Về danh sách đơn hàng</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-lg flex-col justify-center px-4 py-12">
      <Card className="overflow-hidden rounded-[2rem] border-slate-200/80 shadow-xl shadow-teal-950/10">
        <div className="bg-gradient-to-r from-[#005BAA] to-[#0D9488] px-6 py-5 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-6 w-6" aria-hidden="true" />
              <span className="text-lg font-bold tracking-tight">
                VNPAY Sandbox Gateway
              </span>
            </div>
            <Badge className="border-white/30 bg-white/20 text-white">
              Chế độ Dev Mock
            </Badge>
          </div>
          <p className="mt-1.5 text-xs text-white/85">
            Mô phỏng cổng thanh toán VNPay với chữ ký HMAC-SHA512 thật phía backend.
          </p>
        </div>

        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Xác nhận giao dịch thanh toán</CardTitle>
          <CardDescription>
            Chọn kết quả mô phỏng bên dưới để kiểm thử luồng callback VNPay an toàn.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Đơn vị thụ hưởng</span>
              <span className="font-semibold text-slate-900">Shop Giải Khát</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Mã đơn hàng</span>
              <span className="font-mono font-semibold text-slate-900">
                {orderCode}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Số tiền thanh toán</span>
              <span className="text-lg font-bold tabular-nums text-primary-hover">
                {formatVnd(amount)}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-teal-50/80 px-3.5 py-2.5 text-xs text-teal-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Backend sẽ ký tham số bằng HMAC-SHA512 và chuyển hướng qua{" "}
              <code className="font-mono">/api/v1/payments/vnpay-return</code> để xác thực chữ ký và cập nhật đơn hàng.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              type="button"
              size="lg"
              className="rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
              disabled={submitting !== null}
              onClick={() => handleSimulate(true)}
            >
              {submitting === "success" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              Thanh toán thành công
            </Button>

            <Button
              type="button"
              size="lg"
              variant="destructive"
              className="rounded-xl font-semibold"
              disabled={submitting !== null}
              onClick={() => handleSimulate(false)}
            >
              {submitting === "cancel" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" aria-hidden="true" />
              )}
              Hủy giao dịch
            </Button>
          </div>

          <div className="text-center">
            <Link
              href={`/orders/${encodeURIComponent(orderCode)}`}
              className="text-xs font-medium text-muted-foreground hover:text-primary hover:underline"
            >
              Quay lại chi tiết đơn hàng
            </Link>
          </div>
        </CardContent>
      </Card>
    </PageTransition>
  );
}

export default function VnpayMockPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-muted-foreground">
          Đang tải cổng thanh toán VNPay Mock...
        </div>
      }
    >
      <VnpayMockContent />
    </React.Suspense>
  );
}
