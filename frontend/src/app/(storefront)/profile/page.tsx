"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2, Save, ShieldCheck, User } from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
import {
  changePasswordFormSchema,
  profileFormSchema,
  type ChangePasswordFormValues,
  type ProfileFormValues,
} from "@/lib/checkout-schema";
import { getUserRoleLabel } from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import { PageTransition } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ProvinceDto, UserProfileDto, WardDto } from "@/types/api";

export default function ProfilePage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const setUser = useAuthStore((s) => s.setUser);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema) as unknown as Resolver<ProfileFormValues>,
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      address: "",
      provinceId: 0,
      wardId: 0,
    },
  });

  const passwordForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const selectedProvinceId = Number(profileForm.watch("provinceId") || 0);

  React.useEffect(() => {
    if (!user) return;
    profileForm.reset({
      fullName: user.fullName ?? "",
      phone: user.phone ?? "",
      email: user.email ?? "",
      address: user.address ?? "",
      provinceId: user.provinceId ?? 0,
      wardId: user.wardId ?? 0,
    });
  }, [user, profileForm]);

  const { data: provinces = [] } = useQuery({
    queryKey: ["geography", "provinces"],
    queryFn: () => apiClient.get<ProvinceDto[]>("/api/v1/geography/provinces"),
    staleTime: 10 * 60_000,
    enabled: Boolean(user),
  });

  const { data: wards = [] } = useQuery({
    queryKey: ["geography", "wards", selectedProvinceId],
    queryFn: () =>
      apiClient.get<WardDto[]>(
        `/api/v1/geography/provinces/${selectedProvinceId}/wards`
      ),
    staleTime: 10 * 60_000,
    enabled: Boolean(user && selectedProvinceId > 0),
  });

  const handleUpdateProfile = async (values: ProfileFormValues) => {
    try {
      const updated = await apiClient.put<UserProfileDto>("/api/v1/auth/profile", {
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        email: values.email?.trim() || null,
        address: values.address?.trim() || null,
        wardId: values.wardId && values.wardId > 0 ? values.wardId : null,
      });
      setUser(updated);
      toast.success("Cập nhật hồ sơ thành công!");
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể cập nhật hồ sơ."
      );
    }
  };

  const handleChangePassword = async (values: ChangePasswordFormValues) => {
    try {
      await apiClient.put<void>("/api/v1/auth/change-password", {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      toast.success("Đổi mật khẩu thành công. Vui lòng đăng nhập lại.");
      setUser(null);
      router.replace("/login");
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể đổi mật khẩu."
      );
    }
  };

  if (!isInitialized) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-muted-foreground">
        Đang tải thông tin tài khoản...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Card className="rounded-3xl p-8">
          <ShieldCheck className="mx-auto h-10 w-10 text-primary" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Vui lòng đăng nhập
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Đăng nhập để xem và cập nhật thông tin cá nhân của bạn.
          </p>
          <Button asChild className="mt-6 rounded-xl">
            <Link href="/login?redirect=/profile">Đăng nhập</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="fresh-mesh-bg mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-teal-700 text-lg font-bold text-white shadow-md shadow-teal-600/20">
            {user.fullName.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {user.fullName}
            </h1>
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span>@{user.username}</span>
              <Badge variant="default">{getUserRoleLabel(user.role)}</Badge>
            </div>
          </div>
        </div>
        {user.role === "Customer" && (
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/orders">Xem đơn hàng của tôi</Link>
          </Button>
        )}
      </div>

      <Tabs defaultValue="info" className="space-y-6">
        <TabsList>
          <TabsTrigger value="info" className="gap-1.5">
            <User className="h-4 w-4" aria-hidden="true" />
            Thông tin cá nhân
          </TabsTrigger>
          <TabsTrigger value="password" className="gap-1.5">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Đổi mật khẩu
          </TabsTrigger>
        </TabsList>

        <TabsContent value="info">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle>Thông tin liên hệ & địa chỉ mặc định</CardTitle>
              <CardDescription>
                Thông tin này sẽ được điền sẵn mỗi khi bạn thanh toán đơn hàng.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={profileForm.handleSubmit(handleUpdateProfile)}
                className="space-y-4"
                noValidate
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="fullName">Họ và tên *</Label>
                    <Input
                      id="fullName"
                      {...profileForm.register("fullName")}
                    />
                    {profileForm.formState.errors.fullName && (
                      <p className="text-xs font-medium text-rose-600">
                        {profileForm.formState.errors.fullName.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Số điện thoại *</Label>
                    <Input id="phone" {...profileForm.register("phone")} />
                    {profileForm.formState.errors.phone && (
                      <p className="text-xs font-medium text-rose-600">
                        {profileForm.formState.errors.phone.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    {...profileForm.register("email")}
                  />
                  {profileForm.formState.errors.email && (
                    <p className="text-xs font-medium text-rose-600">
                      {profileForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="provinceId">Tỉnh / Thành phố</Label>
                    <select
                      id="provinceId"
                      className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm"
                      {...profileForm.register("provinceId", {
                        valueAsNumber: true,
                      })}
                    >
                      <option value={0}>-- Chọn Tỉnh / Thành phố --</option>
                      {provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="wardId">Phường / Xã</Label>
                    <select
                      id="wardId"
                      className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm disabled:opacity-50"
                      disabled={selectedProvinceId <= 0}
                      {...profileForm.register("wardId", {
                        valueAsNumber: true,
                      })}
                    >
                      <option value={0}>-- Chọn Phường / Xã --</option>
                      {wards.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="address">Địa chỉ cụ thể</Label>
                  <Input
                    id="address"
                    placeholder="Số nhà, tên đường..."
                    {...profileForm.register("address")}
                  />
                </div>

                <Button
                  type="submit"
                  className="rounded-xl"
                  disabled={profileForm.formState.isSubmitting}
                >
                  {profileForm.formState.isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" aria-hidden="true" />
                  )}
                  Lưu thay đổi
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="password">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle>Đổi mật khẩu đăng nhập</CardTitle>
              <CardDescription>
                Sau khi đổi mật khẩu, toàn bộ phiên cũ sẽ được thu hồi và bạn cần đăng nhập lại.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={passwordForm.handleSubmit(handleChangePassword)}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-1.5">
                  <Label htmlFor="currentPassword">Mật khẩu hiện tại *</Label>
                  <Input
                    id="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    {...passwordForm.register("currentPassword")}
                  />
                  {passwordForm.formState.errors.currentPassword && (
                    <p className="text-xs font-medium text-rose-600">
                      {passwordForm.formState.errors.currentPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="newPassword">Mật khẩu mới *</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    autoComplete="new-password"
                    {...passwordForm.register("newPassword")}
                  />
                  {passwordForm.formState.errors.newPassword && (
                    <p className="text-xs font-medium text-rose-600">
                      {passwordForm.formState.errors.newPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">Xác nhận mật khẩu mới *</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    {...passwordForm.register("confirmPassword")}
                  />
                  {passwordForm.formState.errors.confirmPassword && (
                    <p className="text-xs font-medium text-rose-600">
                      {passwordForm.formState.errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="rounded-xl"
                  disabled={passwordForm.formState.isSubmitting}
                >
                  {passwordForm.formState.isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                  )}
                  Cập nhật mật khẩu
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageTransition>
  );
}
