"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, CupSoda, Loader2, Lock, User } from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
import { loginFormSchema, type LoginFormValues } from "@/lib/checkout-schema";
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
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12">
      <Card className="rounded-3xl border-slate-200/80 shadow-lg shadow-slate-900/5">
        <CardHeader className="space-y-2 pb-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <CupSoda className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl font-bold text-slate-900">
            Đăng nhập tài khoản
          </CardTitle>
          <CardDescription>
            Đăng nhập Shop Giải Khát để đặt đồ uống nhanh chóng và theo dõi đơn hàng.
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

            <div className="space-y-1.5">
              <Label htmlFor="username">Tên đăng nhập</Label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder="Nhập tên đăng nhập"
                  className="pl-9"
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
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu"
                  className="pl-9"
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
              className="mt-2 w-full rounded-xl font-semibold"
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
        </CardContent>
      </Card>
    </div>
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
