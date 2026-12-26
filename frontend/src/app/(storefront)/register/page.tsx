"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, CupSoda, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
import {
  registerFormSchema,
  type RegisterFormValues,
} from "@/lib/checkout-schema";
import { useAuthStore } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

      // Auto-login right after registration for smooth UX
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
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-lg flex-col justify-center px-4 py-12">
      <Card className="rounded-3xl border-slate-200/80 shadow-lg shadow-slate-900/5">
        <CardHeader className="space-y-2 pb-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <CupSoda className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl font-bold text-slate-900">
            Tạo tài khoản mới
          </CardTitle>
          <CardDescription>
            Nhận mã ưu đãi thành viên và quản lý đơn hàng thuận tiện hơn.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
              className="mt-2 w-full rounded-xl font-semibold"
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
              Đăng nhập
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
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
