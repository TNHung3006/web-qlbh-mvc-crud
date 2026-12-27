"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { calcDiscountPercent, formatVnd } from "@/lib/format";
import { useCartStore } from "@/stores/cart-store";
import type { ProductDto } from "@/types/api";

interface ProductQuickViewModalProps {
  product: ProductDto;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProductQuickViewModal({
  product,
  open,
  onOpenChange,
}: ProductQuickViewModalProps) {
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const [quantity, setQuantity] = React.useState(1);

  React.useEffect(() => {
    if (open) setQuantity(1);
  }, [open, product.id]);

  const discountPercent = calcDiscountPercent(
    product.unitPrice,
    product.salePrice
  );
  const hasRealDiscount = discountPercent !== null && product.salePrice != null;
  const displayPrice = hasRealDiscount
    ? (product.salePrice as number)
    : product.unitPrice;
  const isOutOfStock = product.stockQuantity <= 0;

  const handleAdd = () => {
    if (isOutOfStock) return;
    addItem(
      {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl ?? null,
        unitName: product.unitName,
        unitPrice: product.unitPrice,
        salePrice: hasRealDiscount ? product.salePrice : null,
        maxStock: product.stockQuantity,
      },
      quantity
    );
    toast.success(`Đã thêm ${quantity} × "${product.name}" vào giỏ hàng`);
    onOpenChange(false);
    setDrawerOpen(true);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl overflow-hidden p-0">
        <div className="grid grid-cols-1 sm:grid-cols-12">
          {/* Product image stage */}
          <div className="relative flex items-center justify-center bg-gradient-to-br from-slate-50 via-white to-teal-50/60 p-6 sm:col-span-5">
            {product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt={product.name}
                className="max-h-56 w-full object-contain drop-shadow-[0_14px_20px_rgba(15,23,42,0.14)]"
              />
            ) : (
              <Package className="h-16 w-16 text-slate-300" aria-hidden="true" />
            )}
            {hasRealDiscount && (
              <Badge className="absolute left-3.5 top-3.5 border-0 bg-gradient-to-r from-orange-500 to-accent px-2.5 py-0.5 text-xs font-bold text-white shadow-sm">
                -{discountPercent}%
              </Badge>
            )}
          </div>

          {/* Product details & actions */}
          <div className="flex flex-col p-5 sm:col-span-7 sm:p-6">
            <DialogHeader>
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                <Badge variant="default">{product.categoryName}</Badge>
                <Badge variant="secondary">{product.brandName}</Badge>
              </div>
              <DialogTitle className="text-lg font-bold leading-snug text-slate-900">
                {product.name}
              </DialogTitle>
              <DialogDescription className="text-xs">
                SKU: {product.sku} · ĐVT: {product.unitName}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 rounded-2xl border border-teal-100/80 bg-gradient-to-r from-teal-50/50 to-orange-50/35 p-3.5">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-2xl font-bold tabular-nums text-primary-hover">
                  {formatVnd(displayPrice)}
                </span>
                {hasRealDiscount && (
                  <span className="text-sm text-slate-400 line-through tabular-nums">
                    {formatVnd(product.unitPrice)}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold">
                {isOutOfStock ? (
                  <span className="inline-flex items-center gap-1 text-rose-600">
                    <XCircle className="h-3.5 w-3.5" />
                    Tạm hết hàng
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Còn {product.stockQuantity} {product.unitName} sẵn giao ngay
                  </span>
                )}
              </div>
            </div>

            {product.description && (
              <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-600">
                {product.description}
              </p>
            )}

            <div className="mt-auto space-y-3 pt-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-700">
                  Số lượng
                </span>
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    disabled={isOutOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-white disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-9 text-center text-sm font-bold tabular-nums text-slate-900">
                    {isOutOfStock ? 0 : quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    disabled={isOutOfStock || quantity >= product.stockQuantity}
                    onClick={() =>
                      setQuantity((q) => Math.min(product.stockQuantity, q + 1))
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-white disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={handleAdd}
                  className="btn-shimmer flex-1 rounded-xl font-bold"
                >
                  <ShoppingCart className="h-4 w-4" />
                  {isOutOfStock ? "Hết hàng" : "Thêm vào giỏ"}
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => onOpenChange(false)}
                >
                  <Link href={`/products/${product.slug}`}>
                    Chi tiết
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
