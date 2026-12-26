"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";
import { formatDateTime, formatVnd } from "@/lib/format";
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
import type { DiscountType, PagedResult, VoucherDto } from "@/types/api";

interface VoucherFormState {
  id?: number;
  code: string;
  name: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount: string;
  minOrderAmount: number;
  usageLimit: string;
  usageLimitPerUser: string;
  startAt: string;
  endAt: string;
  isActive: boolean;
}

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function createDefaultVoucherForm(): VoucherFormState {
  const now = new Date();
  const nextMonth = new Date(now);
  nextMonth.setDate(now.getDate() + 30);
  return {
    code: "",
    name: "",
    discountType: "FixedAmount",
    discountValue: 15_000,
    maxDiscountAmount: "",
    minOrderAmount: 50_000,
    usageLimit: "100",
    usageLimitPerUser: "1",
    startAt: toLocalDateTimeInput(now.toISOString()),
    endAt: toLocalDateTimeInput(nextMonth.toISOString()),
    isActive: true,
  };
}

export default function AdminVouchersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [form, setForm] = React.useState<VoucherFormState>(
    createDefaultVoucherForm
  );
  const [saving, setSaving] = React.useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "vouchers", search],
    queryFn: () =>
      apiClient.get<PagedResult<VoucherDto>>(
        `/api/v1/admin/vouchers${buildQueryString({
          search: search.trim() || undefined,
          page: 1,
          pageSize: 50,
        })}`
      ),
  });

  const vouchers = data?.items ?? [];

  const openCreate = () => {
    setForm(createDefaultVoucherForm());
    setDialogOpen(true);
  };

  const openEdit = (v: VoucherDto) => {
    setForm({
      id: v.id,
      code: v.code,
      name: v.name,
      discountType: v.discountType,
      discountValue: v.discountValue,
      maxDiscountAmount:
        v.maxDiscountAmount != null ? String(v.maxDiscountAmount) : "",
      minOrderAmount: v.minOrderAmount,
      usageLimit: v.usageLimit != null ? String(v.usageLimit) : "",
      usageLimitPerUser:
        v.usageLimitPerUser != null ? String(v.usageLimitPerUser) : "",
      startAt: toLocalDateTimeInput(v.startAt),
      endAt: toLocalDateTimeInput(v.endAt),
      isActive: v.isActive,
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      toast.error("Vui lòng nhập mã và tên chương trình khuyến mãi.");
      return;
    }

    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      maxDiscountAmount:
        form.discountType === "Percentage" && form.maxDiscountAmount.trim() !== ""
          ? Number(form.maxDiscountAmount)
          : null,
      minOrderAmount: Number(form.minOrderAmount || 0),
      usageLimit:
        form.usageLimit.trim() !== "" ? Number(form.usageLimit) : null,
      usageLimitPerUser:
        form.usageLimitPerUser.trim() !== ""
          ? Number(form.usageLimitPerUser)
          : null,
      startAt: new Date(form.startAt).toISOString(),
      endAt: new Date(form.endAt).toISOString(),
      isActive: form.isActive,
    };

    setSaving(true);
    try {
      if (form.id) {
        await apiClient.put(`/api/v1/admin/vouchers/${form.id}`, payload);
        toast.success("Đã cập nhật mã giảm giá.");
      } else {
        await apiClient.post("/api/v1/admin/vouchers", payload);
        toast.success("Đã tạo mã giảm giá mới.");
      }
      setDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "vouchers"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể lưu mã giảm giá."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (v: VoucherDto) => {
    try {
      await apiClient.patch(`/api/v1/admin/vouchers/${v.id}/toggle`);
      toast.success(
        v.isActive ? `Đã tạm ngưng mã ${v.code}.` : `Đã kích hoạt mã ${v.code}.`
      );
      await queryClient.invalidateQueries({ queryKey: ["admin", "vouchers"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể thay đổi trạng thái."
      );
    }
  };

  const handleDelete = async (v: VoucherDto) => {
    if (!window.confirm(`Xóa mã giảm giá ${v.code}?`)) return;
    try {
      await apiClient.delete(`/api/v1/admin/vouchers/${v.id}`);
      toast.success(`Đã xóa mã ${v.code}.`);
      await queryClient.invalidateQueries({ queryKey: ["admin", "vouchers"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể xóa mã giảm giá."
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Quản lý Khuyến mãi (Voucher)
          </h1>
          <p className="text-sm text-muted-foreground">
            Tạo mã giảm giá theo phần trăm hoặc số tiền cố định và theo dõi lượt sử dụng thực tế.
          </p>
        </div>
        <Button type="button" className="rounded-xl" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Tạo mã giảm giá
        </Button>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã hoặc tên chương trình..."
              className="pl-9"
            />
          </div>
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
          ) : vouchers.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              Chưa có mã giảm giá nào.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã / Chương trình</TableHead>
                    <TableHead>Mức giảm</TableHead>
                    <TableHead>Đơn tối thiểu</TableHead>
                    <TableHead>Lượt sử dụng</TableHead>
                    <TableHead>Hiệu lực</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vouchers.map((v) => {
                    const usagePct =
                      v.usageLimit && v.usageLimit > 0
                        ? Math.min(
                            100,
                            Math.round((v.usedCount / v.usageLimit) * 100)
                          )
                        : null;
                    return (
                      <TableRow key={v.id}>
                        <TableCell>
                          <p className="font-mono text-sm font-bold text-primary-hover">
                            {v.code}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {v.name}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm font-semibold">
                          {v.discountType === "Percentage"
                            ? `${v.discountValue}%${
                                v.maxDiscountAmount
                                  ? ` (tối đa ${formatVnd(v.maxDiscountAmount)})`
                                  : ""
                              }`
                            : formatVnd(v.discountValue)}
                        </TableCell>
                        <TableCell className="tabular-nums text-sm">
                          {formatVnd(v.minOrderAmount)}
                        </TableCell>
                        <TableCell className="min-w-36">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span>
                              {v.usedCount} / {v.usageLimit ?? "∞"}
                            </span>
                            {usagePct !== null && (
                              <span className="text-muted-foreground">
                                {usagePct}%
                              </span>
                            )}
                          </div>
                          {usagePct !== null && (
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${usagePct}%` }}
                              />
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <p>{formatDateTime(v.startAt)}</p>
                          <p>→ {formatDateTime(v.endAt)}</p>
                        </TableCell>
                        <TableCell>
                          <Badge variant={v.isActive ? "success" : "secondary"}>
                            {v.isActive ? "Đang bật" : "Tạm ngưng"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => handleToggle(v)}
                              title={v.isActive ? "Tạm ngưng" : "Kích hoạt"}
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => openEdit(v)}
                              aria-label="Sửa mã"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-rose-600"
                              onClick={() => handleDelete(v)}
                              aria-label="Xóa mã"
                            >
                              <Trash2 className="h-4 w-4" />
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {form.id ? "Cập nhật mã giảm giá" : "Tạo mã giảm giá mới"}
            </DialogTitle>
            <DialogDescription>
              Cấu hình điều kiện áp dụng, giới hạn lượt dùng và thời gian hiệu lực.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="vCode">Mã giảm giá *</Label>
                <Input
                  id="vCode"
                  value={form.code}
                  onChange={(e) =>
                    setForm({ ...form, code: e.target.value.toUpperCase() })
                  }
                  placeholder="VD: GIAM15K"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vName">Tên chương trình *</Label>
                <Input
                  id="vName"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="VD: Giảm 15k đơn từ 100k"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="vType">Loại giảm *</Label>
                <select
                  id="vType"
                  className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  value={form.discountType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      discountType: e.target.value as DiscountType,
                    })
                  }
                >
                  <option value="FixedAmount">Số tiền cố định (đ)</option>
                  <option value="Percentage">Phần trăm (%)</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="vVal">Giá trị giảm *</Label>
                <Input
                  id="vVal"
                  type="number"
                  min={1}
                  value={form.discountValue}
                  onChange={(e) =>
                    setForm({ ...form, discountValue: Number(e.target.value) })
                  }
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vMax">Giảm tối đa (nếu %)</Label>
                <Input
                  id="vMax"
                  type="number"
                  min={0}
                  disabled={form.discountType !== "Percentage"}
                  value={form.maxDiscountAmount}
                  onChange={(e) =>
                    setForm({ ...form, maxDiscountAmount: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="vMin">Đơn tối thiểu (đ)</Label>
                <Input
                  id="vMin"
                  type="number"
                  min={0}
                  value={form.minOrderAmount}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      minOrderAmount: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vLimit">Tổng lượt tối đa</Label>
                <Input
                  id="vLimit"
                  type="number"
                  min={1}
                  placeholder="Không giới hạn"
                  value={form.usageLimit}
                  onChange={(e) =>
                    setForm({ ...form, usageLimit: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vPerUser">Lượt / khách</Label>
                <Input
                  id="vPerUser"
                  type="number"
                  min={1}
                  placeholder="Không giới hạn"
                  value={form.usageLimitPerUser}
                  onChange={(e) =>
                    setForm({ ...form, usageLimitPerUser: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="vStart">Bắt đầu từ *</Label>
                <Input
                  id="vStart"
                  type="datetime-local"
                  value={form.startAt}
                  onChange={(e) =>
                    setForm({ ...form, startAt: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vEnd">Kết thúc lúc *</Label>
                <Input
                  id="vEnd"
                  type="datetime-local"
                  value={form.endAt}
                  onChange={(e) => setForm({ ...form, endAt: e.target.value })}
                  required
                />
              </div>
            </div>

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
                Lưu mã giảm giá
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
