"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";
import { formatDateTime, getUserRoleLabel } from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PagedResult, StaffListItemDto, UserRole } from "@/types/api";

interface StaffFormState {
  id?: number;
  username: string;
  password: string;
  fullName: string;
  phone: string;
  email: string;
  role: Exclude<UserRole, "Customer">;
  isActive: boolean;
}

const EMPTY_STAFF: StaffFormState = {
  username: "",
  password: "",
  fullName: "",
  phone: "",
  email: "",
  role: "Cashier",
  isActive: true,
};

export default function AdminStaffPage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const [search, setSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string>("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [form, setForm] = React.useState<StaffFormState>(EMPTY_STAFF);
  const [saving, setSaving] = React.useState(false);

  const isAdmin = currentUser?.role === "Admin";

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "staff", search, roleFilter],
    queryFn: () =>
      apiClient.get<PagedResult<StaffListItemDto>>(
        `/api/v1/admin/staff${buildQueryString({
          search: search.trim() || undefined,
          role: roleFilter || undefined,
          page: 1,
          pageSize: 50,
        })}`
      ),
    enabled: isAdmin,
  });

  if (!isAdmin) {
    return (
      <Card className="mx-auto max-w-md rounded-3xl p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          Chỉ Quản trị viên mới được quản lý nhân viên
        </h1>
      </Card>
    );
  }

  const staffList = data?.items ?? [];

  const openCreate = () => {
    setForm(EMPTY_STAFF);
    setDialogOpen(true);
  };

  const openEdit = (s: StaffListItemDto) => {
    setForm({
      id: s.id,
      username: s.username,
      password: "",
      fullName: s.fullName,
      phone: s.phone,
      email: s.email ?? "",
      role: (s.role === "Customer" ? "Cashier" : s.role) as Exclude<
        UserRole,
        "Customer"
      >,
      isActive: s.isActive,
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.phone.trim()) {
      toast.error("Vui lòng nhập họ tên và số điện thoại.");
      return;
    }

    setSaving(true);
    try {
      if (form.id) {
        await apiClient.put(`/api/v1/admin/staff/${form.id}`, {
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || null,
          role: form.role,
          isActive: form.isActive,
          newPassword: form.password.trim() || null,
        });
        toast.success("Đã cập nhật tài khoản nhân viên.");
      } else {
        if (!form.username.trim() || form.password.length < 6) {
          toast.error("Tên đăng nhập và mật khẩu (>= 6 ký tự) là bắt buộc.");
          setSaving(false);
          return;
        }
        await apiClient.post("/api/v1/admin/staff", {
          username: form.username.trim(),
          password: form.password,
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || null,
          role: form.role,
          isActive: form.isActive,
        });
        toast.success("Đã tạo tài khoản nhân viên mới.");
      }
      setDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "staff"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể lưu nhân viên."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: StaffListItemDto) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa tài khoản nhân viên "${s.fullName}" (@${s.username})?`
      )
    ) {
      return;
    }
    try {
      await apiClient.delete(`/api/v1/admin/staff/${s.id}`);
      toast.success(`Đã xóa nhân viên ${s.fullName}.`);
      await queryClient.invalidateQueries({ queryKey: ["admin", "staff"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể xóa nhân viên."
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Quản lý nhân viên & Phân quyền
          </h1>
          <p className="text-sm text-muted-foreground">
            Cấp tài khoản, đổi vai trò (Quản trị viên / Thu ngân / Thủ kho) hoặc khóa phiên đăng nhập tức thì.
          </p>
        </div>
        <Button type="button" className="rounded-xl" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Thêm nhân viên
        </Button>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, tài khoản hoặc SĐT nhân viên..."
              className="pl-9"
            />
          </div>
          <select
            aria-label="Lọc vai trò"
            className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="">Tất cả vai trò</option>
            <option value="Admin">Quản trị viên</option>
            <option value="Cashier">Thu ngân</option>
            <option value="Warehouse">Thủ kho</option>
          </select>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : staffList.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              Không tìm thấy nhân viên nào.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nhân viên</TableHead>
                    <TableHead>Vai trò</TableHead>
                    <TableHead>Liên hệ</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Cập nhật</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {staffList.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <p className="font-semibold text-slate-900">
                          {s.fullName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          @{s.username}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            s.role === "Admin"
                              ? "default"
                              : s.role === "Cashier"
                                ? "info"
                                : "accent"
                          }
                        >
                          {getUserRoleLabel(s.role)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium">{s.phone}</p>
                        {s.email && (
                          <p className="text-muted-foreground">{s.email}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={s.isActive ? "success" : "destructive"}>
                          {s.isActive ? "Đang hoạt động" : "Đã khóa"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(s.updatedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => openEdit(s)}
                            aria-label="Sửa nhân viên"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {s.id !== currentUser?.id && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-rose-600"
                              onClick={() => handleDelete(s)}
                              aria-label="Xóa nhân viên"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {form.id ? "Cập nhật tài khoản nhân viên" : "Thêm nhân viên mới"}
            </DialogTitle>
            <DialogDescription>
              Khi đổi vai trò hoặc khóa tài khoản, toàn bộ Refresh Token của nhân viên sẽ tự động bị thu hồi.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {!form.id && (
              <div className="space-y-1">
                <Label htmlFor="sUser">Tên đăng nhập *</Label>
                <Input
                  id="sUser"
                  value={form.username}
                  onChange={(e) =>
                    setForm({ ...form, username: e.target.value })
                  }
                  required
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="sFullName">Họ và tên *</Label>
                <Input
                  id="sFullName"
                  value={form.fullName}
                  onChange={(e) =>
                    setForm({ ...form, fullName: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sPhone">Số điện thoại *</Label>
                <Input
                  id="sPhone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="sEmail">Email</Label>
                <Input
                  id="sEmail"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sRole">Vai trò *</Label>
                <select
                  id="sRole"
                  className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  value={form.role}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      role: e.target.value as Exclude<UserRole, "Customer">,
                    })
                  }
                >
                  <option value="Admin">Quản trị viên (Admin)</option>
                  <option value="Cashier">Thu ngân (Cashier)</option>
                  <option value="Warehouse">Thủ kho (Warehouse)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="sPass">
                {form.id
                  ? "Đặt lại mật khẩu mới (để trống nếu giữ nguyên)"
                  : "Mật khẩu *"}
              </Label>
              <Input
                id="sPass"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required={!form.id}
              />
            </div>

            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                className="h-4 w-4 accent-teal-600"
              />
              Tài khoản đang hoạt động
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Lưu thông tin
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
