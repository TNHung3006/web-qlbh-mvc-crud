"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  CheckCircle2,
  CupSoda,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
import {
  registerFormSchema,
  type RegisterFormValues,
} from "@/lib/checkout-schema";
import { useAuthStore } from "@/stores/auth-store";
import { PageTransition } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import type { UserProfileDto } from "@/types/api";

function safeRedirectTarget(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }
  return null;
}

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setUser = useAuthStore((s) => s.setUser);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const redirectTo = safeRedirectTarget(searchParams.get("redirect"));

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      username: "",
      fullName: "",
      phone: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await apiClient.post<UserProfileDto>("/api/v1/auth/register", {
        username: values.username.trim(),
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        email: values.email?.trim() || null,
        password: values.password,
      });

      const profile = await apiClient.post<UserProfileDto>(
        "/api/v1/auth/login",
        {
          username: values.username.trim(),
          password: values.password,
        }
      );
      setUser(profile);
      toast.success("Đăng ký tài khoản thành công!");
      router.replace(redirectTo ?? "/");
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Không thể đăng ký lúc này. Vui lòng thử lại.";
      setServerError(message);
    }
  };

  return (
    <PageTransition className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-5xl flex-col justify-center px-4 py-10 sm:px-6">
      <Card className="grid grid-cols-1 overflow-hidden rounded-[2rem] border-slate-200/80 bg-white shadow-xl shadow-teal-950/[0.06] lg:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-teal-900 to-emerald-800 p-8 text-white lg:col-span-5 lg:flex">
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-teal-400/25 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-48 w-48 rounded-full bg-orange-400/25 blur-2xl" />

          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-teal-100 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              Thành viên Shop Giải Khát
            </span>
            <h2 className="mt-5 text-2xl font-bold leading-snug tracking-tight">
              Đăng ký miễn phí, mở khóa mã giảm giá ngay hôm nay.
            </h2>
            <p className="mt-2.5 text-xs leading-relaxed text-teal-100/85">
              Chỉ mất 30 giây để tạo tài khoản và đặt hàng nhanh với địa chỉ lưu
              sẵn.
            </p>
          </div>

          <ul className="relative z-10 space-y-2.5 text-xs text-teal-50/90">
            {[
              "Áp dụng nhanh mã ưu đãi GIAIKHAT10, GIAM15K",
              "Theo dõi trạng thái giao hàng theo thời gian thực",
              "Tải hóa đơn PDF mọi lúc trong lịch sử đơn hàng",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-teal-300"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Right Form Panel */}
        <div className="p-6 sm:p-9 lg:col-span-7">
          <div className="mb-6">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-primary lg:hidden">
              <CupSoda className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 lg:mt-0">
              Tạo tài khoản mới
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Điền thông tin cơ bản bên dưới để bắt đầu mua sắm.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            {serverError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
              >
                {serverError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="username">Tên đăng nhập *</Label>
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder="vd: nguyenvana"
                  {...register("username")}
                />
                {errors.username && (
                  <p className="text-xs font-medium text-rose-600">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="phone">Số điện thoại *</Label>
                <Input
                  id="phone"
                  autoComplete="tel"
                  placeholder="0905123456"
                  {...register("phone")}
                />
                {errors.phone && (
                  <p className="text-xs font-medium text-rose-600">
                    {errors.phone.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Họ và tên *</Label>
                <Input
                  id="fullName"
                  autoComplete="name"
                  placeholder="Nguyễn Văn A"
                  {...register("fullName")}
                />
                {errors.fullName && (
                  <p className="text-xs font-medium text-rose-600">
                    {errors.fullName.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email (không bắt buộc)</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="email@example.com"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-xs font-medium text-rose-600">
                    {errors.email.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="password">Mật khẩu *</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Ít nhất 6 ký tự"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-xs font-medium text-rose-600">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Xác nhận mật khẩu *</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu"
                  {...register("confirmPassword")}
                />
                {errors.confirmPassword && (
                  <p className="text-xs font-medium text-rose-600">
                    {errors.confirmPassword.message}
                  </p>
                )}
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              className="btn-shimmer mt-2 w-full rounded-xl font-semibold"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Đang tạo tài khoản...
                </>
              ) : (
                <>
                  Đăng ký tài khoản
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Đã có tài khoản?{" "}
            <Link
              href={
                redirectTo
                  ? `/login?redirect=${encodeURIComponent(redirectTo)}`
                  : "/login"
              }
              className="font-semibold text-primary hover:underline"
            >
              Đăng nhập ngay
            </Link>
          </p>
        </div>
      </Card>
    </PageTransition>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-muted-foreground">
          Đang tải trang đăng ký...
        </div>
      }
    >
      <RegisterFormContent />
    </React.Suspense>
  );
}
