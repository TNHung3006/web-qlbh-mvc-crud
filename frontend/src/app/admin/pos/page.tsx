"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Banknote,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Printer,
  QrCode,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { getPosEffectivePrice, usePosStore } from "@/stores/pos-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  CustomerListItemDto,
  PagedResult,
  ProductDto,
  ProductGroupDto,
  SalesOrderDto,
  VoucherPreviewDto,
} from "@/types/api";

const CASH_SUGGESTIONS = [50_000, 100_000, 200_000, 500_000];

export default function AdminPosPage() {
  const queryClient = useQueryClient();

  const tabs = usePosStore((s) => s.tabs);
  const activeTabId = usePosStore((s) => s.activeTabId);
  const activeTab = usePosStore((s) => s.activeTab());
  const createTab = usePosStore((s) => s.createTab);
  const switchTab = usePosStore((s) => s.switchTab);
  const closeTab = usePosStore((s) => s.closeTab);
  const clearActiveTab = usePosStore((s) => s.clearActiveTab);
  const addItem = usePosStore((s) => s.addItem);
  const updateQuantity = usePosStore((s) => s.updateQuantity);
  const removeItem = usePosStore((s) => s.removeItem);
  const setCustomer = usePosStore((s) => s.setCustomer);
  const setAppliedVoucher = usePosStore((s) => s.setAppliedVoucher);
  const setPaymentMethod = usePosStore((s) => s.setPaymentMethod);
  const setCashReceived = usePosStore((s) => s.setCashReceived);
  const setNote = usePosStore((s) => s.setNote);
  const subtotal = usePosStore((s) => s.subtotal());
  const discountAmount = usePosStore((s) => s.discountAmount());
  const totalAmount = usePosStore((s) => s.totalAmount());
  const changeAmount = usePosStore((s) => s.changeAmount());

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [selectedGroupId, setSelectedGroupId] = React.useState<number | undefined>(
    undefined
  );
  const [voucherCodeInput, setVoucherCodeInput] = React.useState("");
  const [checkingVoucher, setCheckingVoucher] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [completedOrder, setCompletedOrder] = React.useState<SalesOrderDto | null>(
    null
  );

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(t);
  }, [search]);

  const { data: groups = [] } = useQuery({
    queryKey: ["catalog", "groups"],
    queryFn: () => apiClient.get<ProductGroupDto[]>("/api/v1/catalog/groups"),
    staleTime: 5 * 60_000,
  });

  const { data: productsResult, isLoading: loadingProducts } = useQuery({
    queryKey: ["pos", "products", debouncedSearch, selectedGroupId],
    queryFn: () =>
      apiClient.get<PagedResult<ProductDto>>(
        `/api/v1/products${buildQueryString({
          search: debouncedSearch || undefined,
          groupId: selectedGroupId,
          inStockOnly: false,
          page: 1,
          pageSize: 48,
        })}`
      ),
  });

  const { data: customersResult } = useQuery({
    queryKey: ["pos", "customers"],
    queryFn: () =>
      apiClient.get<PagedResult<CustomerListItemDto>>(
        `/api/v1/admin/customers${buildQueryString({ page: 1, pageSize: 50 })}`
      ),
    staleTime: 60_000,
  });

  const products = productsResult?.items ?? [];
  const customers = customersResult?.items ?? [];

  const handleApplyVoucher = async () => {
    const code = voucherCodeInput.trim().toUpperCase();
    if (!code) return;
    setCheckingVoucher(true);
    try {
      const preview = await apiClient.post<VoucherPreviewDto>(
        "/api/v1/vouchers/preview",
        { code, subtotal }
      );
      setAppliedVoucher({
        code: preview.code,
        name: preview.name,
        discountAmount: preview.discountAmount,
        minOrderAmount: preview.minOrderAmount,
      });
      toast.success(`Đã áp mã ${preview.code} (-${formatVnd(preview.discountAmount)})`);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Mã giảm giá không hợp lệ."
      );
    } finally {
      setCheckingVoucher(false);
    }
  };

  const handleCheckout = async () => {
    if (activeTab.items.length === 0) {
      toast.error("Chưa có sản phẩm nào trong hóa đơn.");
      return;
    }

    if (activeTab.paymentMethod === "Cash" && activeTab.cashReceived < totalAmount) {
      toast.error("Tiền khách đưa chưa đủ tổng thanh toán.");
      return;
    }

    setSubmitting(true);
    try {
      const order = await apiClient.post<SalesOrderDto>("/api/v1/pos/checkout", {
        items: activeTab.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        customerId: activeTab.customerId,
        voucherCode: activeTab.appliedVoucher?.code ?? null,
        paymentMethod: activeTab.paymentMethod,
        cashReceived:
          activeTab.paymentMethod === "Cash" ? activeTab.cashReceived : null,
        note: activeTab.note.trim() || null,
      });

      setCompletedOrder(order);
      clearActiveTab();
      setVoucherCodeInput("");
      toast.success(`Thanh toán thành công! Mã đơn ${order.orderCode}`);
      await queryClient.invalidateQueries({ queryKey: ["pos", "products"] });
      await queryClient.invalidateQueries({ queryKey: ["reports"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể thanh toán POS."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenInvoicePdf = (orderId: number) => {
    window.open(
      `/api/v1/orders/${orderId}/invoice-pdf`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div className="space-y-4">
      {/* Top header + draft invoice tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            Bán hàng tại quầy (POS)
          </h1>
          <p className="text-xs text-muted-foreground">
            Bấm vào sản phẩm để thêm nhanh • Phí giao hàng POS luôn 0 đ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                className={`flex items-center rounded-xl border text-xs font-semibold transition-all ${
                  isActive
                    ? "border-primary bg-primary text-white shadow-sm shadow-teal-600/20"
                    : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className="px-3 py-1.5 cursor-pointer"
                >
                  {tab.label}
                  {tab.items.length > 0 && ` (${tab.items.length})`}
                </button>
                {tabs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => closeTab(tab.id)}
                    aria-label={`Đóng ${tab.label}`}
                    className={`pr-2 ${
                      isActive ? "text-white/80 hover:text-white" : "text-slate-400 hover:text-slate-700"
                    }`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-xl text-xs"
            onClick={() => createTab()}
          >
            <Plus className="h-3.5 w-3.5" />
            Hóa đơn mới
          </Button>
        </div>
      </div>

      {/* 2-Column POS Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Search, Group Filter, Product Grid */}
        <div className="space-y-4 lg:col-span-7 xl:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên đồ uống hoặc mã SKU..."
                className="pl-9"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedGroupId(undefined)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  selectedGroupId === undefined
                    ? "bg-primary text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Tất cả
              </button>
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    selectedGroupId === g.id
                      ? "bg-primary text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>

          {loadingProducts ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <Skeleton key={idx} className="h-44 rounded-2xl" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-sm text-muted-foreground">
              Không tìm thấy sản phẩm phù hợp.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => {
                const outOfStock = product.stockQuantity <= 0;
                const price =
                  product.salePrice != null &&
                  product.salePrice < product.unitPrice
                    ? product.salePrice
                    : product.unitPrice;
                const inCart = activeTab.items.find(
                  (i) => i.productId === product.id
                );

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => {
                      addItem(
                        {
                          productId: product.id,
                          sku: product.sku,
                          name: product.name,
                          unitName: product.unitName,
                          imageUrl: product.imageUrl,
                          unitPrice: product.unitPrice,
                          salePrice: product.salePrice,
                          maxStock: product.stockQuantity,
                        },
                        1
                      );
                    }}
                    className={`group relative flex flex-col rounded-2xl border bg-white p-2.5 text-left transition-all duration-150 ${
                      outOfStock
                        ? "cursor-not-allowed border-slate-200 opacity-55"
                        : inCart
                          ? "cursor-pointer border-primary bg-teal-50/25 ring-2 ring-primary/25 shadow-sm active:scale-[0.97]"
                          : "cursor-pointer border-slate-200/90 hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md active:scale-[0.97]"
                    }`}
                  >
                    {inCart && (
                      <motion.span
                        key={inCart.quantity}
                        initial={{ scale: 0.7 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 520, damping: 24 }}
                        className="absolute right-2 top-2 z-10 flex h-6 min-w-6 items-center justify-center rounded-full bg-gradient-to-r from-teal-600 to-primary px-1.5 text-[11px] font-bold text-white shadow-sm tabular-nums"
                      >
                        {inCart.quantity}
                      </motion.span>
                    )}
                    <div className="shine-stage aspect-[4/3] w-full overflow-hidden rounded-xl bg-gradient-to-b from-slate-50 to-teal-50/45 p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={product.imageUrl || "/uploads/products/banner.jpg"}
                        alt={product.name}
                        className="h-full w-full object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-2"
                      />
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs font-semibold leading-snug text-slate-900">
                      {product.name}
                    </p>
                    <div className="mt-auto flex items-baseline justify-between gap-1 pt-2">
                      <span className="text-sm font-bold tabular-nums text-primary-hover">
                        {formatVnd(price)}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          outOfStock ? "text-rose-600" : "text-slate-500"
                        }`}
                      >
                        {outOfStock
                          ? "Hết hàng"
                          : `Tồn ${product.stockQuantity}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: POS Cart & Payment Panel */}
        <div className="lg:col-span-5 xl:col-span-4">
          <div className="sticky top-20 flex flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-md shadow-slate-900/[0.04]">
            {/* Customer selector */}
            <div className="mb-3 flex items-center gap-2">
              <UserRound className="h-4 w-4 shrink-0 text-primary" />
              <select
                aria-label="Chọn khách hàng"
                className="flex h-9 w-full rounded-lg border border-input bg-white px-2.5 text-sm"
                value={activeTab.customerId ?? 0}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  if (id <= 0) {
                    setCustomer(null, "Khách lẻ");
                  } else {
                    const found = customers.find((c) => c.id === id);
                    setCustomer(
                      id,
                      found ? `${found.fullName} (${found.phone})` : undefined
                    );
                  }
                }}
              >
                <option value={0}>Khách lẻ (vãng lai)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — {c.phone}
                  </option>
                ))}
              </select>
            </div>

            <Separator className="mb-3" />

            {/* Cart Items */}
            <div className="max-h-72 min-h-40 space-y-2 overflow-y-auto pr-1">
              {activeTab.items.length === 0 ? (
                <div className="flex h-40 flex-col items-center justify-center text-center text-xs text-muted-foreground">
                  <ShoppingCart className="mb-2 h-8 w-8 text-slate-300" />
                  Chọn sản phẩm bên trái để thêm vào hóa đơn
                </div>
              ) : (
                activeTab.items.map((item) => {
                  const price = getPosEffectivePrice(item);
                  return (
                    <div
                      key={item.productId}
                      className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatVnd(price)} / {item.unitName}
                        </p>
                      </div>

                      <div className="flex items-center rounded-lg border border-slate-200 bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.productId, item.quantity - 1)
                          }
                          className="p-1 text-slate-600 hover:bg-slate-100"
                          aria-label="Giảm số lượng"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-7 text-center text-xs font-bold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.maxStock}
                          onClick={() =>
                            updateQuantity(item.productId, item.quantity + 1)
                          }
                          className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          aria-label="Tăng số lượng"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <p className="w-20 text-right text-xs font-bold tabular-nums text-slate-900">
                        {formatVnd(price * item.quantity)}
                      </p>

                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label="Xóa món"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <Separator className="my-3" />

            {/* Voucher */}
            <div className="space-y-2">
              {activeTab.appliedVoucher ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs">
                  <span className="font-semibold text-emerald-800">
                    Mã {activeTab.appliedVoucher.code} (-
                    {formatVnd(discountAmount)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setAppliedVoucher(null)}
                    className="text-emerald-700 hover:text-emerald-900"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={voucherCodeInput}
                      onChange={(e) =>
                        setVoucherCodeInput(e.target.value.toUpperCase())
                      }
                      placeholder="Mã giảm giá..."
                      className="h-9 pl-8 text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={checkingVoucher || subtotal <= 0}
                    onClick={handleApplyVoucher}
                  >
                    {checkingVoucher ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Áp"
                    )}
                  </Button>
                </div>
              )}
            </div>

            {/* Payment method */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod("Cash")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                  activeTab.paymentMethod === "Cash"
                    ? "border-primary bg-primary/10 text-primary-hover"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Banknote className="h-4 w-4" />
                Tiền mặt
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("VietQR")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                  activeTab.paymentMethod === "VietQR"
                    ? "border-primary bg-primary/10 text-primary-hover"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <QrCode className="h-4 w-4" />
                VietQR
              </button>
            </div>

            {/* Cash input & quick denominations */}
            {activeTab.paymentMethod === "Cash" && (
              <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700">
                    Tiền khách đưa
                  </span>
                  <Input
                    type="number"
                    min={0}
                    step={1000}
                    value={activeTab.cashReceived || ""}
                    onChange={(e) => setCashReceived(Number(e.target.value || 0))}
                    placeholder="0"
                    className="h-8 w-36 text-right font-bold tabular-nums"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashReceived(totalAmount)}
                    className="rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    Vừa đủ
                  </button>
                  {CASH_SUGGESTIONS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCashReceived(val)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-primary hover:text-primary"
                    >
                      {val / 1000}k
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-muted-foreground">Tiền thừa trả khách</span>
                  <span
                    className={`font-bold tabular-nums ${
                      changeAmount < 0 ? "text-rose-600" : "text-emerald-700"
                    }`}
                  >
                    {changeAmount < 0
                      ? `Thiếu ${formatVnd(Math.abs(changeAmount))}`
                      : formatVnd(changeAmount)}
                  </span>
                </div>
              </div>
            )}

            {/* Note */}
            <div className="mt-3">
              <Input
                value={activeTab.note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú hóa đơn (tùy chọn)..."
                className="h-8 text-xs"
              />
            </div>

            {/* Totals */}
            <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-sm">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Tạm tính</span>
                <span className="tabular-nums">{formatVnd(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-xs text-emerald-700">
                  <span>Giảm giá</span>
                  <span className="tabular-nums">
                    -{formatVnd(discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="font-bold text-slate-900">Khách phải trả</span>
                <span className="text-xl font-bold tabular-nums text-primary-hover">
                  {formatVnd(totalAmount)}
                </span>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              className="btn-shimmer mt-3 w-full rounded-xl font-bold"
              disabled={submitting || activeTab.items.length === 0}
              onClick={handleCheckout}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                `Thanh toán • ${formatVnd(totalAmount)}`
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Completed POS Invoice Modal */}
      <Dialog
        open={Boolean(completedOrder)}
        onOpenChange={(open) => {
          if (!open) setCompletedOrder(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <DialogTitle className="text-center">
              Thanh toán tại quầy thành công!
            </DialogTitle>
            <DialogDescription className="text-center">
              Hóa đơn đã được ghi nhận hoàn tất và trừ tồn kho tự động.
            </DialogDescription>
          </DialogHeader>

          {completedOrder && (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Mã hóa đơn</span>
                <span className="font-mono font-bold">
                  {completedOrder.orderCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tổng thanh toán</span>
                <span className="font-bold tabular-nums text-primary-hover">
                  {formatVnd(completedOrder.totalAmount)}
                </span>
              </div>
              {completedOrder.cashReceived != null && (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Khách đưa</span>
                    <span className="tabular-nums">
                      {formatVnd(completedOrder.cashReceived)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Tiền thừa</span>
                    <span className="font-bold tabular-nums text-emerald-700">
                      {formatVnd(completedOrder.changeAmount ?? 0)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Trạng thái</span>
                <Badge variant="success">Hoàn tất</Badge>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:justify-center">
            {completedOrder && (
              <Button
                type="button"
                className="rounded-xl"
                onClick={() => handleOpenInvoicePdf(completedOrder.id)}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                In hóa đơn PDF
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => setCompletedOrder(null)}
            >
              Bán đơn tiếp theo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
