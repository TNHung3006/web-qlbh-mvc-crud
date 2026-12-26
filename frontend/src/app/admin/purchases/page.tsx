"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";
import {
  formatDateTime,
  formatVnd,
  getPurchaseOrderStatusBadge,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import type {
  PagedResult,
  ProductAdminDto,
  PurchaseOrderDto,
  PurchaseOrderStatus,
  SupplierDto,
} from "@/types/api";

interface PoDraftLine {
  productId: number;
  quantity: number;
  importUnitPrice: number;
}

export default function AdminPurchasesPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = React.useState<
    PurchaseOrderStatus | ""
  >("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [detailPo, setDetailPo] = React.useState<PurchaseOrderDto | null>(null);
  const [busyId, setBusyId] = React.useState<number | null>(null);

  // Draft PO form state
  const [supplierId, setSupplierId] = React.useState<number>(0);
  const [note, setNote] = React.useState("");
  const [lines, setLines] = React.useState<PoDraftLine[]>([
    { productId: 0, quantity: 10, importUnitPrice: 0 },
  ]);
  const [creating, setCreating] = React.useState(false);

  const { data: poResult, isLoading } = useQuery({
    queryKey: ["admin", "purchase-orders", statusFilter],
    queryFn: () =>
      apiClient.get<PagedResult<PurchaseOrderDto>>(
        `/api/v1/purchase-orders${buildQueryString({
          status: statusFilter || undefined,
          page: 1,
          pageSize: 30,
        })}`
      ),
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ["catalog", "suppliers"],
    queryFn: () => apiClient.get<SupplierDto[]>("/api/v1/catalog/suppliers"),
    staleTime: 5 * 60_000,
  });

  const { data: productsResult } = useQuery({
    queryKey: ["admin", "products", "all-for-po"],
    queryFn: () =>
      apiClient.get<PagedResult<ProductAdminDto>>(
        `/api/v1/admin/products${buildQueryString({ page: 1, pageSize: 100 })}`
      ),
    staleTime: 60_000,
  });

  const purchaseOrders = poResult?.items ?? [];
  const products = productsResult?.items ?? [];

  const openCreateModal = () => {
    setSupplierId(suppliers[0]?.id ?? 0);
    setNote("");
    const firstProd = products[0];
    setLines([
      {
        productId: firstProd?.id ?? 0,
        quantity: 20,
        importUnitPrice: firstProd?.costPrice ?? 0,
      },
    ]);
    setCreateOpen(true);
  };

  const addLine = () => {
    const firstProd = products[0];
    setLines((prev) => [
      ...prev,
      {
        productId: firstProd?.id ?? 0,
        quantity: 10,
        importUnitPrice: firstProd?.costPrice ?? 0,
      },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<PoDraftLine>) => {
    setLines((prev) =>
      prev.map((line, i) => (i === idx ? { ...line, ...patch } : line))
    );
  };

  const removeLine = (idx: number) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const draftTotal = lines.reduce(
    (sum, line) => sum + line.quantity * line.importUnitPrice,
    0
  );

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      toast.error("Vui lòng chọn nhà cung cấp.");
      return;
    }

    const validLines = lines.filter(
      (l) => l.productId > 0 && l.quantity > 0 && l.importUnitPrice >= 0
    );
    if (validLines.length === 0) {
      toast.error("Phiếu nhập cần ít nhất 1 dòng sản phẩm hợp lệ.");
      return;
    }

    setCreating(true);
    try {
      await apiClient.post<PurchaseOrderDto>("/api/v1/purchase-orders", {
        supplierId,
        status: "Ordered",
        note: note.trim() || null,
        items: validLines,
      });
      toast.success("Tạo phiếu nhập hàng thành công.");
      setCreateOpen(false);
      await queryClient.invalidateQueries({
        queryKey: ["admin", "purchase-orders"],
      });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể tạo phiếu nhập hàng."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleReceivePo = async (po: PurchaseOrderDto) => {
    if (
      !window.confirm(
        `Xác nhận nhập kho phiếu ${po.orderCode}? Tồn kho sẽ được cộng ngay và giá vốn cập nhật bình quân gia quyền.`
      )
    ) {
      return;
    }

    setBusyId(po.id);
    try {
      const updated = await apiClient.post<PurchaseOrderDto>(
        `/api/v1/purchase-orders/${po.id}/receive`
      );
      toast.success(`Đã nhập kho thành công phiếu ${po.orderCode}!`);
      if (detailPo?.id === po.id) setDetailPo(updated);
      await queryClient.invalidateQueries({
        queryKey: ["admin", "purchase-orders"],
      });
      await queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể xác nhận nhập kho."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelPo = async (po: PurchaseOrderDto) => {
    if (!window.confirm(`Hủy phiếu nhập hàng ${po.orderCode}?`)) return;
    setBusyId(po.id);
    try {
      const updated = await apiClient.post<PurchaseOrderDto>(
        `/api/v1/purchase-orders/${po.id}/cancel`
      );
      toast.success(`Đã hủy phiếu nhập ${po.orderCode}.`);
      if (detailPo?.id === po.id) setDetailPo(updated);
      await queryClient.invalidateQueries({
        queryKey: ["admin", "purchase-orders"],
      });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể hủy phiếu nhập."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Phiếu nhập hàng
          </h1>
          <p className="text-sm text-muted-foreground">
            Tạo phiếu nhập nhiều mặt hàng trên 1 màn hình và xác nhận nhập kho tự động cập nhật tồn & giá vốn.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Lọc trạng thái phiếu nhập"
            className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as PurchaseOrderStatus | "")
            }
          >
            <option value="">Tất cả trạng thái</option>
            <option value="Draft">Bản nháp</option>
            <option value="Ordered">Đã đặt hàng</option>
            <option value="Received">Đã nhập kho</option>
            <option value="Cancelled">Đã hủy</option>
          </select>
          <Button type="button" className="rounded-xl" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Tạo phiếu nhập
          </Button>
        </div>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : purchaseOrders.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              Chưa có phiếu nhập hàng nào.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã phiếu</TableHead>
                    <TableHead>Nhà cung cấp</TableHead>
                    <TableHead>Người tạo</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="text-right">Tổng tiền nhập</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {purchaseOrders.map((po) => {
                    const badge = getPurchaseOrderStatusBadge(po.status);
                    const canReceive =
                      po.status === "Draft" || po.status === "Ordered";
                    return (
                      <TableRow key={po.id}>
                        <TableCell>
                          <p className="font-mono text-xs font-bold text-slate-900">
                            {po.orderCode}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTime(po.createdAt)}
                          </p>
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">
                          {po.supplierName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {po.staffName}
                        </TableCell>
                        <TableCell>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums text-slate-900">
                          {formatVnd(po.totalAmount)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-lg text-xs"
                              onClick={() => setDetailPo(po)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Xem
                            </Button>
                            {canReceive && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-8 rounded-lg text-xs"
                                  disabled={busyId === po.id}
                                  onClick={() => handleReceivePo(po)}
                                >
                                  {busyId === po.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  Nhập kho
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-rose-600"
                                  disabled={busyId === po.id}
                                  onClick={() => handleCancelPo(po)}
                                  aria-label="Hủy phiếu nhập"
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              </>
                            )}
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

      {/* Create PO Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tạo phiếu nhập hàng mới</DialogTitle>
            <DialogDescription>
              Thêm nhiều dòng sản phẩm trong cùng một phiếu nhập. Sau khi tạo, nhấn &ldquo;Nhập kho&rdquo; để cộng tồn và tính lại giá vốn bình quân.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreatePo} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="poSupplier">Nhà cung cấp *</Label>
                <select
                  id="poSupplier"
                  className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  value={supplierId}
                  onChange={(e) => setSupplierId(Number(e.target.value))}
                >
                  <option value={0}>-- Chọn nhà cung cấp --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.phone})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="poNote">Ghi chú</Label>
                <Textarea
                  id="poNote"
                  rows={1}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Số hóa đơn NCC, lô hàng..."
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Danh sách sản phẩm nhập *</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addLine}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm dòng
                </Button>
              </div>

              <div className="space-y-2">
                {lines.map((line, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                  >
                    <div className="col-span-12 sm:col-span-6">
                      <select
                        aria-label="Chọn sản phẩm nhập"
                        className="h-9 w-full rounded-lg border border-input bg-white px-2 text-xs"
                        value={line.productId}
                        onChange={(e) => {
                          const pid = Number(e.target.value);
                          const prod = products.find((p) => p.id === pid);
                          updateLine(idx, {
                            productId: pid,
                            importUnitPrice: prod?.costPrice ?? line.importUnitPrice,
                          });
                        }}
                      >
                        <option value={0}>-- Chọn sản phẩm --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name} (Tồn: {p.stockQuantity})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <Input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) =>
                          updateLine(idx, { quantity: Number(e.target.value) })
                        }
                        placeholder="SL"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <Input
                        type="number"
                        min={0}
                        step={100}
                        value={line.importUnitPrice}
                        onChange={(e) =>
                          updateLine(idx, {
                            importUnitPrice: Number(e.target.value),
                          })
                        }
                        placeholder="Giá nhập (đ)"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-rose-600"
                        disabled={lines.length <= 1}
                        onClick={() => removeLine(idx)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 text-sm">
                <span className="text-muted-foreground">Tổng tiền phiếu nhập:</span>
                <span className="text-lg font-bold tabular-nums text-primary-hover">
                  {formatVnd(draftTotal)}
                </span>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                Lưu phiếu nhập
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* PO Detail Dialog */}
      <Dialog
        open={Boolean(detailPo)}
        onOpenChange={(open) => {
          if (!open) setDetailPo(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {detailPo && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-mono">
                  {detailPo.orderCode}
                  <Badge
                    variant={
                      getPurchaseOrderStatusBadge(detailPo.status).variant
                    }
                  >
                    {getPurchaseOrderStatusBadge(detailPo.status).label}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  NCC: {detailPo.supplierName} • Tạo bởi {detailPo.staffName} lúc{" "}
                  {formatDateTime(detailPo.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead className="text-right">SL</TableHead>
                    <TableHead className="text-right">Đơn giá nhập</TableHead>
                    <TableHead className="text-right">Thành tiền</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detailPo.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <p className="font-medium">{item.productName}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {item.productSku} • {item.unitName}
                        </p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {item.quantity}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatVnd(item.importUnitPrice)}
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums">
                        {formatVnd(item.lineTotal)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex justify-between border-t pt-3 text-base font-bold">
                <span>Tổng tiền nhập</span>
                <span className="tabular-nums text-primary-hover">
                  {formatVnd(detailPo.totalAmount)}
                </span>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
