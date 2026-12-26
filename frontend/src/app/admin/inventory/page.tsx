"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  History,
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";
import {
  formatDateTime,
  getInventoryReasonLabel,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  InventoryReason,
  InventoryTransactionDto,
  LowStockProductDto,
  PagedResult,
  ProductAdminDto,
} from "@/types/api";

export default function AdminInventoryPage() {
  const queryClient = useQueryClient();
  const [reasonFilter, setReasonFilter] = React.useState<InventoryReason | "">(
    ""
  );
  const [adjustOpen, setAdjustOpen] = React.useState(false);
  const [adjustProductId, setAdjustProductId] = React.useState<number>(0);
  const [deltaQuantity, setDeltaQuantity] = React.useState<number>(0);
  const [adjustNote, setAdjustNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const { data: lowStock = [], isLoading: loadingLowStock } = useQuery({
    queryKey: ["inventory", "low-stock"],
    queryFn: () =>
      apiClient.get<LowStockProductDto[]>("/api/v1/inventory/low-stock"),
  });

  const { data: ledgerResult, isLoading: loadingLedger } = useQuery({
    queryKey: ["inventory", "transactions", reasonFilter],
    queryFn: () =>
      apiClient.get<PagedResult<InventoryTransactionDto>>(
        `/api/v1/inventory/transactions${buildQueryString({
          reason: reasonFilter || undefined,
          page: 1,
          pageSize: 50,
        })}`
      ),
  });

  const { data: productsResult } = useQuery({
    queryKey: ["admin", "products", "all-for-adjust"],
    queryFn: () =>
      apiClient.get<PagedResult<ProductAdminDto>>(
        `/api/v1/admin/products${buildQueryString({ page: 1, pageSize: 100 })}`
      ),
    staleTime: 60_000,
  });

  const transactions = ledgerResult?.items ?? [];
  const products = productsResult?.items ?? [];

  const openAdjustModal = (presetProductId?: number) => {
    setAdjustProductId(presetProductId ?? products[0]?.id ?? 0);
    setDeltaQuantity(0);
    setAdjustNote("");
    setAdjustOpen(true);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustProductId) {
      toast.error("Vui lòng chọn sản phẩm cần điều chỉnh.");
      return;
    }
    if (!deltaQuantity || deltaQuantity === 0) {
      toast.error("Số lượng chênh lệch phải khác 0 (dương để tăng, âm để giảm).");
      return;
    }
    if (!adjustNote.trim()) {
      toast.error("Vui lòng nhập lý do kiểm kê / điều chỉnh kho.");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post<InventoryTransactionDto>("/api/v1/inventory/adjust", {
        productId: adjustProductId,
        deltaQuantity,
        note: adjustNote.trim(),
      });
      toast.success("Điều chỉnh tồn kho thành công và đã ghi nhật ký!");
      setAdjustOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể điều chỉnh tồn kho."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Nhật ký tồn kho & Cảnh báo
          </h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi mọi biến động xuất/nhập kho (Ledger) và kiểm kê điều chỉnh tồn thủ công.
          </p>
        </div>
        <Button
          type="button"
          className="rounded-xl"
          onClick={() => openAdjustModal()}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Điều chỉnh kho thủ công
        </Button>
      </div>

      <Tabs defaultValue="low-stock" className="space-y-4">
        <TabsList>
          <TabsTrigger value="low-stock" className="gap-1.5">
            <AlertTriangle className="h-4 w-4" />
            Cảnh báo sắp hết hàng ({lowStock.length})
          </TabsTrigger>
          <TabsTrigger value="ledger" className="gap-1.5">
            <History className="h-4 w-4" />
            Nhật ký biến động kho
          </TabsTrigger>
        </TabsList>

        <TabsContent value="low-stock">
          <Card className="rounded-2xl">
            <CardContent className="p-0">
              {loadingLowStock ? (
                <div className="space-y-3 p-6">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-xl" />
                  ))}
                </div>
              ) : lowStock.length === 0 ? (
                <div className="py-14 text-center text-sm text-muted-foreground">
                  Tất cả sản phẩm đều còn tồn kho trên ngưỡng cảnh báo.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sản phẩm</TableHead>
                      <TableHead className="text-right">Tồn hiện tại</TableHead>
                      <TableHead className="text-right">Ngưỡng cảnh báo</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lowStock.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <p className="font-semibold text-slate-900">
                            {item.name}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {item.sku} • {item.unitName}
                          </p>
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge
                            variant={
                              item.stockQuantity <= 0
                                ? "destructive"
                                : "warning"
                            }
                          >
                            {item.stockQuantity} {item.unitName}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {item.lowStockThreshold}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-lg text-xs"
                            onClick={() => openAdjustModal(item.id)}
                          >
                            Kiểm kê / Điều chỉnh
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger" className="space-y-3">
          <div className="flex justify-end">
            <select
              aria-label="Lọc lý do biến động"
              className="h-10 rounded-xl border border-input bg-white px-3 text-sm"
              value={reasonFilter}
              onChange={(e) =>
                setReasonFilter(e.target.value as InventoryReason | "")
              }
            >
              <option value="">Tất cả lý do</option>
              <option value="PurchaseImport">Nhập hàng</option>
              <option value="OnlineSale">Bán online</option>
              <option value="PosSale">Bán tại quầy</option>
              <option value="OrderCancelRestock">Hoàn tồn hủy đơn</option>
              <option value="ManualAdjustment">Điều chỉnh thủ công</option>
            </select>
          </div>

          <Card className="rounded-2xl">
            <CardContent className="p-0">
              {loadingLedger ? (
                <div className="space-y-3 p-6">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-xl" />
                  ))}
                </div>
              ) : transactions.length === 0 ? (
                <div className="py-14 text-center text-sm text-muted-foreground">
                  Chưa có bản ghi biến động tồn kho nào.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Thời gian</TableHead>
                        <TableHead>Sản phẩm</TableHead>
                        <TableHead>Lý do / Chứng từ</TableHead>
                        <TableHead className="text-right">Biến động</TableHead>
                        <TableHead className="text-right">
                          Trước → Sau
                        </TableHead>
                        <TableHead>Ghi chú</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transactions.map((tx) => (
                        <TableRow key={tx.id}>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDateTime(tx.createdAt)}
                          </TableCell>
                          <TableCell>
                            <p className="font-medium text-slate-900">
                              {tx.productName}
                            </p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              {tx.productSku}
                            </p>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {getInventoryReasonLabel(tx.reason)}
                            </Badge>
                            {tx.referenceCode && (
                              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                                {tx.referenceCode}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-bold tabular-nums">
                            <span
                              className={
                                tx.changeQuantity > 0
                                  ? "text-emerald-600"
                                  : "text-rose-600"
                              }
                            >
                              {tx.changeQuantity > 0
                                ? `+${tx.changeQuantity}`
                                : tx.changeQuantity}
                            </span>
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                            {tx.stockBefore} →{" "}
                            <strong className="text-slate-900">
                              {tx.stockAfter}
                            </strong>
                          </TableCell>
                          <TableCell className="max-w-xs truncate text-xs text-slate-600">
                            {tx.note || "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Manual Inventory Adjustment Dialog */}
      <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Điều chỉnh tồn kho thủ công</DialogTitle>
            <DialogDescription>
              Nhập số dương (+N) để cộng thêm hoặc số âm (-N) để trừ tồn (vỡ hỏng, thất thoát). Hệ thống chặn tồn âm.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="adjustProd">Sản phẩm *</Label>
              <select
                id="adjustProd"
                className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                value={adjustProductId}
                onChange={(e) => setAdjustProductId(Number(e.target.value))}
              >
                <option value={0}>-- Chọn sản phẩm --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} (Hiện tồn: {p.stockQuantity})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="deltaQty">Số lượng điều chỉnh (+/-) *</Label>
              <Input
                id="deltaQty"
                type="number"
                value={deltaQuantity}
                onChange={(e) => setDeltaQuantity(Number(e.target.value))}
                placeholder="VD: -2 hoặc +5"
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="adjustNote">Lý do điều chỉnh (bắt buộc) *</Label>
              <Textarea
                id="adjustNote"
                rows={3}
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="VD: Kiểm kê cuối tuần phát hiện vỡ 2 chai..."
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAdjustOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Xác nhận điều chỉnh
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
