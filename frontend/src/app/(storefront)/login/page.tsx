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
  Lock,
  Sparkles,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
import { loginFormSchema, type LoginFormValues } from "@/lib/checkout-schema";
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

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setUser = useAuthStore((s) => s.setUser);
  const existingUser = useAuthStore((s) => s.user);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const redirectTo = safeRedirectTarget(searchParams.get("redirect"));

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  React.useEffect(() => {
    if (existingUser) {
      if (redirectTo) {
        router.replace(redirectTo);
      } else if (existingUser.role !== "Customer") {
        router.replace("/admin");
      } else {
        router.replace("/");
      }
    }
  }, [existingUser, redirectTo, router]);

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const profile = await apiClient.post<UserProfileDto>(
        "/api/v1/auth/login",
        {
          username: values.username.trim(),
          password: values.password,
        }
      );
      setUser(profile);
      toast.success(`Chào mừng ${profile.fullName} quay lại!`);
      if (redirectTo) {
        router.replace(redirectTo);
      } else if (profile.role !== "Customer") {
        router.replace("/admin");
      } else {
        router.replace("/");
      }
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Không thể đăng nhập lúc này. Vui lòng thử lại.";
      setServerError(message);
    }
  };

  return (
    <PageTransition className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-4xl flex-col justify-center px-4 py-10 sm:px-6">
      <Card className="grid grid-cols-1 overflow-hidden rounded-[2rem] border-slate-200/80 bg-white shadow-xl shadow-teal-950/[0.06] md:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-teal-900 to-teal-700 p-8 text-white md:col-span-5 md:flex">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-teal-400/25 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-48 w-48 rounded-full bg-orange-400/20 blur-2xl" />

          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-teal-100 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              Shop Giải Khát
            </span>
            <h2 className="mt-5 text-2xl font-bold leading-snug tracking-tight">
              Đặt đồ uống lạnh nhanh chỉ trong vài chạm.
            </h2>
            <p className="mt-2.5 text-xs leading-relaxed text-teal-100/85">
              Theo dõi đơn hàng trực tuyến, lưu địa chỉ giao nhanh và nhận mã
              giảm giá thành viên mỗi ngày.
            </p>
          </div>

          <ul className="relative z-10 space-y-2.5 text-xs text-teal-50/90">
            {[
              "Miễn phí vận chuyển cho đơn từ 200.000 đ",
              "Thanh toán tiện lợi COD, VietQR & VNPay",
              "Chính hãng 100%, bảo quản lạnh chuẩn",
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
        <div className="p-6 sm:p-9 md:col-span-7">
          <div className="mb-6">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-primary md:hidden">
              <CupSoda className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 md:mt-0">
              Đăng nhập tài khoản
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Chào mừng bạn quay lại Shop Giải Khát.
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

            <div className="space-y-1.5">
              <Label htmlFor="username">Tên đăng nhập</Label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder="Nhập tên đăng nhập"
                  className="pl-10"
                  {...register("username")}
                />
              </div>
              {errors.username && (
                <p className="text-xs font-medium text-rose-600">
                  {errors.username.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Mật khẩu</Label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu"
                  className="pl-10"
                  {...register("password")}
                />
              </div>
              {errors.password && (
                <p className="text-xs font-medium text-rose-600">
                  {errors.password.message}
                </p>
              )}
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
                  Đang đăng nhập...
                </>
              ) : (
                <>
                  Đăng nhập
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Chưa có tài khoản?{" "}
            <Link
              href={
                redirectTo
                  ? `/register?redirect=${encodeURIComponent(redirectTo)}`
                  : "/register"
              }
              className="font-semibold text-primary hover:underline"
            >
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </Card>
    </PageTransition>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-muted-foreground">
          Đang tải trang đăng nhập...
        </div>
      }
    >
      <LoginFormContent />
    </React.Suspense>
  );
}
