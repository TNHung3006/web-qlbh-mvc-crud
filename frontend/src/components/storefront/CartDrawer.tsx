"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  CheckCircle2,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { calcDiscountPercent, formatVnd } from "@/lib/format";
import { useCartStore } from "@/stores/cart-store";
import { cn } from "@/lib/utils";

export const FREE_SHIPPING_THRESHOLD = 200_000;
export const STANDARD_SHIPPING_FEE = 20_000;

export interface ShippingProgress {
  threshold: number;
  remaining: number;
  progressPercent: number;
  isFreeShipping: boolean;
  shippingFee: number;
}

export function calcShippingProgress(subtotal: number): ShippingProgress {
  const safeSubtotal = Number.isFinite(subtotal) ? Math.max(0, subtotal) : 0;
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - safeSubtotal);
  const isFreeShipping = safeSubtotal >= FREE_SHIPPING_THRESHOLD;
  const progressPercent = Math.min(
    100,
    Math.round((safeSubtotal / FREE_SHIPPING_THRESHOLD) * 100)
  );

  return {
    threshold: FREE_SHIPPING_THRESHOLD,
    remaining,
    progressPercent,
    isFreeShipping,
    shippingFee: isFreeShipping ? 0 : STANDARD_SHIPPING_FEE,
  };
}

export function CartDrawer() {
  const items = useCartStore((s) => s.items);
  const drawerOpen = useCartStore((s) => s.drawerOpen);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const effectiveUnitPrice = useCartStore((s) => s.effectiveUnitPrice);

  const subtotal = items.reduce(
    (sum, item) => sum + effectiveUnitPrice(item) * item.quantity,
    0
  );
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const shipping = calcShippingProgress(subtotal);
  const estimatedTotal = subtotal + (items.length > 0 ? shipping.shippingFee : 0);

  return (
    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-border px-5 py-4 pr-12">
          <SheetTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ShoppingBag className="h-5 w-5 text-primary" aria-hidden="true" />
            Giỏ hàng của bạn
            {totalCount > 0 && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary-hover">
                {totalCount}
              </span>
            )}
          </SheetTitle>
          <SheetDescription className="text-xs">
            Kiểm tra sản phẩm trước khi tiến hành thanh toán.
          </SheetDescription>
        </SheetHeader>

        {/* Free shipping progress banner */}
        <div
          className={cn(
            "border-b border-border px-5 py-3",
            shipping.isFreeShipping ? "bg-emerald-50/70" : "bg-teal-50/50"
          )}
        >
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            {shipping.isFreeShipping ? (
              <>
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span className="font-semibold text-emerald-800">
                  Bạn đã được miễn phí vận chuyển!
                </span>
              </>
            ) : (
              <>
                <Truck
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Mua thêm{" "}
                  <strong className="font-bold text-primary-hover tabular-nums">
                    {formatVnd(shipping.remaining)}
                  </strong>{" "}
                  để được miễn phí vận chuyển
                </span>
              </>
            )}
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300",
                shipping.isFreeShipping ? "bg-emerald-500" : "bg-primary"
              )}
              style={{ width: `${shipping.progressPercent}%` }}
            />
          </div>
        </div>

        {/* Cart items list */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <ShoppingBag className="h-8 w-8" aria-hidden="true" />
              </div>
              <p className="mt-4 text-sm font-semibold text-slate-800">
                Giỏ hàng đang trống
              </p>
              <p className="mt-1 max-w-[220px] text-xs text-muted-foreground">
                Khám phá các loại nước giải khát mát lạnh và thêm vào giỏ ngay!
              </p>
              <Button asChild className="mt-5 rounded-xl" size="sm">
                <Link href="/products" onClick={() => setDrawerOpen(false)}>
                  Khám phá đồ uống
                </Link>
              </Button>
            </div>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => {
                const unitPrice = effectiveUnitPrice(item);
                const hasRealDiscount =
                  calcDiscountPercent(item.unitPrice, item.salePrice) !== null;
                const atMaxStock = item.quantity >= item.maxStock;

                return (
                  <li
                    key={item.productId}
                    className="flex gap-3 rounded-xl border border-slate-200/80 bg-white p-3"
                  >
                    <Link
                      href={`/products/${item.slug}`}
                      onClick={() => setDrawerOpen(false)}
                      className="flex h-18 w-18 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 p-1.5"
                    >
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Package
                          className="h-6 w-6 text-slate-300"
                          aria-hidden="true"
                        />
                      )}
                    </Link>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/products/${item.slug}`}
                          onClick={() => setDrawerOpen(false)}
                          className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 hover:text-primary"
                        >
                          {item.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          aria-label="Xóa sản phẩm"
                          className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <span className="mt-0.5 text-[11px] text-muted-foreground">
                        ĐVT: {item.unitName} · Tối đa {item.maxStock}
                      </span>

                      <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-primary-hover tabular-nums">
                            {formatVnd(unitPrice * item.quantity)}
                          </span>
                          {hasRealDiscount && (
                            <span className="text-[11px] text-slate-400 line-through tabular-nums">
                              {formatVnd(item.unitPrice * item.quantity)}
                            </span>
                          )}
                        </div>

                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                          <button
                            type="button"
                            aria-label="Giảm số lượng"
                            onClick={() =>
                              updateQuantity(item.productId, item.quantity - 1)
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-l-lg text-slate-600 transition-colors hover:bg-slate-200/70"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-[2rem] text-center text-xs font-semibold tabular-nums text-slate-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Tăng số lượng"
                            disabled={atMaxStock}
                            onClick={() =>
                              updateQuantity(item.productId, item.quantity + 1)
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-r-lg text-slate-600 transition-colors hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Summary footer */}
        {items.length > 0 && (
          <SheetFooter className="mt-0 border-t border-border bg-slate-50/70 px-5 py-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Tạm tính</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatVnd(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Phí vận chuyển dự kiến</span>
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    shipping.isFreeShipping
                      ? "text-emerald-700"
                      : "text-slate-900"
                  )}
                >
                  {shipping.isFreeShipping
                    ? "Miễn phí"
                    : formatVnd(shipping.shippingFee)}
                </span>
              </div>
              <Separator className="my-2" />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">
                  Tổng tạm tính
                </span>
                <span className="text-lg font-bold text-primary-hover tabular-nums">
                  {formatVnd(estimatedTotal)}
                </span>
              </div>
            </div>

            <Button
              asChild
              variant="accent"
              size="lg"
              className="mt-3 w-full rounded-xl font-bold"
            >
              <Link href="/checkout" onClick={() => setDrawerOpen(false)}>
                Tiến hành thanh toán
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full text-xs text-muted-foreground"
              onClick={() => setDrawerOpen(false)}
            >
              Tiếp tục mua sắm
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
