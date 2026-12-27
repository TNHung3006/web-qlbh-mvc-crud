"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
import {
  checkoutFormSchema,
  type CheckoutFormValues,
} from "@/lib/checkout-schema";
import { formatVnd } from "@/lib/format";
import { calcShippingProgress } from "@/components/storefront/CartDrawer";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { PageTransition } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type {
  ProvinceDto,
  SalesOrderDto,
  VnpayCreateResultDto,
  VoucherPreviewDto,
  WardDto,
} from "@/types/api";

const PAYMENT_OPTIONS = [
  {
    value: "COD" as const,
    title: "Thanh toán khi nhận hàng (COD)",
    description: "Kiểm tra hàng và thanh toán tiền mặt trực tiếp cho nhân viên giao hàng.",
    icon: Truck,
  },
  {
    value: "VietQR" as const,
    title: "Chuyển khoản VietQR",
    description: "Quét mã QR ngân hàng tự động điền số tiền và mã đơn hàng. Giữ đơn 15 phút.",
    icon: QrCode,
  },
  {
    value: "VNPay" as const,
    title: "Thanh toán qua cổng VNPay",
    description: "Thanh toán trực tuyến nhanh chóng qua thẻ ATM nội địa / QR VNPay.",
    icon: CreditCard,
  },
];

export default function CheckoutPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const items = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);
  const subtotal = useCartStore((s) => s.subtotal());
  const effectiveUnitPrice = useCartStore((s) => s.effectiveUnitPrice);

  const [voucherInput, setVoucherInput] = React.useState("");
  const [appliedVoucher, setAppliedVoucher] =
    React.useState<VoucherPreviewDto | null>(null);
  const [voucherError, setVoucherError] = React.useState<string | null>(null);
  const [isCheckingVoucher, setIsCheckingVoucher] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema) as unknown as Resolver<CheckoutFormValues>,
    defaultValues: {
      recipientName: "",
      recipientPhone: "",
      provinceId: 0,
      wardId: 0,
      shippingAddress: "",
      paymentMethod: "COD",
      note: "",
    },
  });

  const selectedProvinceId = Number(watch("provinceId") || 0);
  const selectedPaymentMethod = watch("paymentMethod");

  // Prefill from logged-in customer profile
  React.useEffect(() => {
    if (!user) return;
    setValue("recipientName", user.fullName || "");
    setValue("recipientPhone", user.phone || "");
    if (user.address) setValue("shippingAddress", user.address);
    if (user.provinceId) setValue("provinceId", user.provinceId);
    if (user.wardId) setValue("wardId", user.wardId);
  }, [user, setValue]);

  const { data: provinces = [], isLoading: loadingProvinces } = useQuery({
    queryKey: ["geography", "provinces"],
    queryFn: () => apiClient.get<ProvinceDto[]>("/api/v1/geography/provinces"),
    staleTime: 10 * 60_000,
  });

  const { data: wards = [], isLoading: loadingWards } = useQuery({
    queryKey: ["geography", "wards", selectedProvinceId],
    queryFn: () =>
      apiClient.get<WardDto[]>(
        `/api/v1/geography/provinces/${selectedProvinceId}/wards`
      ),
    enabled: selectedProvinceId > 0,
    staleTime: 10 * 60_000,
  });

  // Reset wardId when province changes and current ward doesn't belong to it
  React.useEffect(() => {
    if (selectedProvinceId <= 0) {
      setValue("wardId", 0);
      return;
    }
    if (wards.length > 0) {
      const currentWard = Number(watch("wardId") || 0);
      if (currentWard > 0 && !wards.some((w) => w.id === currentWard)) {
        setValue("wardId", 0);
      }
    }
  }, [selectedProvinceId, wards, setValue, watch]);

  // Re-validate voucher if subtotal changes
  React.useEffect(() => {
    if (!appliedVoucher) return;
    if (subtotal <= 0 || subtotal < appliedVoucher.minOrderAmount) {
      setAppliedVoucher(null);
      setVoucherError("Giỏ hàng thay đổi nên mã giảm giá đã được gỡ bỏ.");
    }
  }, [subtotal, appliedVoucher]);

  const discountAmount = appliedVoucher?.discountAmount ?? 0;
  const shippingInfo = calcShippingProgress(subtotal);
  const shippingFee = items.length > 0 ? shippingInfo.shippingFee : 0;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  const handleApplyVoucher = async () => {
    const code = voucherInput.trim().toUpperCase();
    if (!code) {
      setVoucherError("Vui lòng nhập mã giảm giá.");
      return;
    }

    setVoucherError(null);
    setIsCheckingVoucher(true);
    try {
      const preview = await apiClient.post<VoucherPreviewDto>(
        "/api/v1/vouchers/preview",
        { code, subtotal }
      );
      setAppliedVoucher(preview);
      setVoucherInput(preview.code);
      toast.success(
        `Áp dụng mã ${preview.code}: giảm ${formatVnd(preview.discountAmount)}`
      );
    } catch (err) {
      setAppliedVoucher(null);
      setVoucherError(
        err instanceof ApiError
          ? err.message
          : "Mã giảm giá không hợp lệ hoặc đã hết hạn."
      );
    } finally {
      setIsCheckingVoucher(false);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherInput("");
    setVoucherError(null);
  };

  const onSubmit = async (values: CheckoutFormValues) => {
    if (items.length === 0) {
      toast.error("Giỏ hàng đang trống.");
      return;
    }
    setSubmitError(null);
    try {
      const order = await apiClient.post<SalesOrderDto>(
        "/api/v1/orders/checkout",
        {
          recipientName: values.recipientName.trim(),
          recipientPhone: values.recipientPhone.trim(),
          shippingAddress: values.shippingAddress.trim(),
          wardId: values.wardId,
          note: values.note?.trim() || null,
          paymentMethod: values.paymentMethod,
          voucherCode: appliedVoucher?.code ?? null,
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
        }
      );

      clearCart();
      toast.success(`Đặt hàng thành công! Mã đơn: ${order.orderCode}`);

      if (values.paymentMethod === "VNPay") {
        try {
          const vnpay = await apiClient.post<VnpayCreateResultDto>(
            `/api/v1/payments/vnpay-create/${encodeURIComponent(order.orderCode)}`
          );
          if (vnpay.paymentUrl.startsWith("http")) {
            window.location.href = vnpay.paymentUrl;
          } else {
            router.push(vnpay.paymentUrl);
          }
          return;
        } catch (payErr) {
          toast.warning(
            payErr instanceof ApiError
              ? `${payErr.message} Bạn có thể thanh toán lại trong chi tiết đơn hàng.`
              : "Không khởi tạo được link VNPay ngay lúc này. Chuyển sang chi tiết đơn hàng."
          );
        }
      }

      router.push(`/orders/${encodeURIComponent(order.orderCode)}`);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Không thể hoàn tất đơn hàng. Vui lòng thử lại.";
      setSubmitError(message);
      toast.error(message);
    }
  };

  if (!isInitialized) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-muted-foreground">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Vui lòng đăng nhập để thanh toán
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Đăng nhập tài khoản khách hàng để lưu địa chỉ nhận hàng, áp mã giảm giá và theo dõi đơn hàng của bạn.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild className="rounded-xl">
              <Link href="/login?redirect=/checkout">Đăng nhập</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/register?redirect=/checkout">Tạo tài khoản</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (user.role !== "Customer") {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <h1 className="text-xl font-bold text-slate-900">
            Tài khoản nhân viên không đặt đơn online tại đây
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Bạn đang đăng nhập bằng quyền <strong>{user.role}</strong>. Hãy sử dụng màn hình POS tại quầy trong trang quản trị hoặc đăng nhập tài khoản khách hàng.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild className="rounded-xl">
              <Link href="/admin/pos">Mở POS bán tại quầy</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/products">Về gian hàng</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <ShoppingBag className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Giỏ hàng của bạn đang trống
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Hãy thêm vài thức uống mát lạnh vào giỏ trước khi tiến hành thanh toán nhé.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link href="/products">Khám phá sản phẩm</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="fresh-mesh-bg mb-6 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Tiếp tục mua sắm
            </Link>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Thanh toán đơn hàng
            </h1>
          </div>

          <ol
            aria-label="Các bước thanh toán"
            className="flex items-center gap-2 text-xs font-semibold sm:gap-3"
          >
            <li className="flex items-center gap-1.5 text-emerald-700">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                1
              </span>
              <span className="hidden sm:inline">Giỏ hàng</span>
            </li>
            <li className="h-px w-5 bg-teal-300 sm:w-8" aria-hidden="true" />
            <li className="flex items-center gap-1.5 text-primary-hover">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white shadow-xs">
                2
              </span>
              <span>Giao hàng &amp; Thanh toán</span>
            </li>
            <li className="h-px w-5 bg-slate-200 sm:w-8" aria-hidden="true" />
            <li className="flex items-center gap-1.5 text-slate-400">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                3
              </span>
              <span className="hidden sm:inline">Hoàn tất</span>
            </li>
          </ol>
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="grid grid-cols-1 gap-8 lg:grid-cols-12"
        noValidate
      >
        {/* Left: Shipping & Payment */}
        <div className="space-y-6 lg:col-span-7">
          {submitError && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
            >
              {submitError}
            </div>
          )}

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="h-5 w-5 text-primary" aria-hidden="true" />
                Thông tin giao hàng
              </CardTitle>
              <CardDescription>
                Điền đầy đủ thông tin người nhận để Shop giao hàng nhanh nhất.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="recipientName">Họ tên người nhận *</Label>
                  <Input
                    id="recipientName"
                    placeholder="Nguyễn Văn A"
                    {...register("recipientName")}
                  />
                  {errors.recipientName && (
                    <p className="text-xs font-medium text-rose-600">
                      {errors.recipientName.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="recipientPhone">Số điện thoại *</Label>
                  <Input
                    id="recipientPhone"
                    placeholder="0905123456"
                    {...register("recipientPhone")}
                  />
                  {errors.recipientPhone && (
                    <p className="text-xs font-medium text-rose-600">
                      {errors.recipientPhone.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="provinceId">Tỉnh / Thành phố *</Label>
                  <select
                    id="provinceId"
                    className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    disabled={loadingProvinces}
                    {...register("provinceId", { valueAsNumber: true })}
                  >
                    <option value={0}>-- Chọn Tỉnh / Thành phố --</option>
                    {provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {errors.provinceId && (
                    <p className="text-xs font-medium text-rose-600">
                      {errors.provinceId.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="wardId">Phường / Xã *</Label>
                  <select
                    id="wardId"
                    className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    disabled={selectedProvinceId <= 0 || loadingWards}
                    {...register("wardId", { valueAsNumber: true })}
                  >
                    <option value={0}>
                      {selectedProvinceId <= 0
                        ? "-- Chọn Tỉnh trước --"
                        : loadingWards
                          ? "Đang tải..."
                          : "-- Chọn Phường / Xã --"}
                    </option>
                    {wards.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                  {errors.wardId && (
                    <p className="text-xs font-medium text-rose-600">
                      {errors.wardId.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="shippingAddress">Địa chỉ cụ thể *</Label>
                <Input
                  id="shippingAddress"
                  placeholder="Số nhà, tên đường, tòa nhà..."
                  {...register("shippingAddress")}
                />
                {errors.shippingAddress && (
                  <p className="text-xs font-medium text-rose-600">
                    {errors.shippingAddress.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="note">Ghi chú đơn hàng (không bắt buộc)</Label>
                <Textarea
                  id="note"
                  rows={2}
                  placeholder="VD: Giao giờ hành chính, gọi trước khi đến..."
                  {...register("note")}
                />
                {errors.note && (
                  <p className="text-xs font-medium text-rose-600">
                    {errors.note.message}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <CreditCard className="h-5 w-5 text-primary" aria-hidden="true" />
                Phương thức thanh toán
              </CardTitle>
              <CardDescription>
                Chọn hình thức thanh toán tiện lợi nhất cho bạn.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {PAYMENT_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = selectedPaymentMethod === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-all ${
                      active
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      value={option.value}
                      className="mt-1 h-4 w-4 accent-teal-600"
                      {...register("paymentMethod")}
                    />
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-primary">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {option.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {option.description}
                      </p>
                    </div>
                  </label>
                );
              })}
              {errors.paymentMethod && (
                <p className="text-xs font-medium text-rose-600">
                  {errors.paymentMethod.message}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Order Summary & Voucher */}
        <div className="lg:col-span-5">
          <Card className="sticky top-24 rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg">
                Tóm tắt đơn hàng ({items.reduce((sum, i) => sum + i.quantity, 0)} sản phẩm)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                {items.map((item) => {
                  const price = effectiveUnitPrice(item);
                  return (
                    <div
                      key={item.productId}
                      className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5"
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white p-1">
                        <img
                          src={item.imageUrl || "/uploads/products/banner.jpg"}
                          alt={item.name}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatVnd(price)} × {item.quantity} ({item.unitName})
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900">
                        {formatVnd(price * item.quantity)}
                      </p>
                    </div>
                  );
                })}
              </div>

              <Separator />

              {/* Voucher Input */}
              <div className="space-y-2">
                <Label htmlFor="voucherCode" className="flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Mã giảm giá
                </Label>
                {appliedVoucher ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span className="font-bold text-emerald-800">
                          {appliedVoucher.code}
                        </span>
                        <Badge variant="success">
                          -{formatVnd(appliedVoucher.discountAmount)}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-emerald-700">
                        {appliedVoucher.name}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-emerald-700 hover:bg-emerald-100"
                      onClick={handleRemoveVoucher}
                      aria-label="Gỡ mã giảm giá"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      id="voucherCode"
                      value={voucherInput}
                      onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                      placeholder="Nhập mã (VD: GIAIKHAT10)"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleApplyVoucher}
                      disabled={isCheckingVoucher}
                    >
                      {isCheckingVoucher ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Áp dụng"
                      )}
                    </Button>
                  </div>
                )}
                {voucherError && (
                  <p className="text-xs font-medium text-rose-600">
                    {voucherError}
                  </p>
                )}
              </div>

              <Separator />

              {/* Totals */}
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Tạm tính</span>
                  <span className="font-medium tabular-nums">
                    {formatVnd(subtotal)}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span>Giảm giá voucher</span>
                    <span className="font-semibold tabular-nums">
                      -{formatVnd(discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Phí giao hàng</span>
                  <span className="font-medium tabular-nums">
                    {shippingFee === 0 ? (
                      <span className="font-semibold text-emerald-600">
                        Miễn phí
                      </span>
                    ) : (
                      formatVnd(shippingFee)
                    )}
                  </span>
                </div>
                <Separator />
                <div className="flex items-center justify-between pt-1">
                  <span className="text-base font-bold text-slate-900">
                    Tổng thanh toán
                  </span>
                  <span className="text-xl font-bold tabular-nums text-primary-hover">
                    {formatVnd(totalAmount)}
                  </span>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full rounded-xl font-semibold"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Đang tạo đơn hàng...
                  </>
                ) : (
                  `Đặt hàng ngay • ${formatVnd(totalAmount)}`
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </form>
    </PageTransition>
  );
}
