"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Eye, Package, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProductQuickViewModal } from "@/components/storefront/ProductQuickViewModal";
import { calcDiscountPercent, formatVnd } from "@/lib/format";
import { useCartStore } from "@/stores/cart-store";
import { cn } from "@/lib/utils";
import type { ProductDto } from "@/types/api";

export interface ProductCardProps {
  product: ProductDto;
  className?: string;
}

export function ProductCard({ product, className }: ProductCardProps) {
  const addItem = useCartStore((s) => s.addItem);
  const [imgError, setImgError] = React.useState(false);
  const [justAdded, setJustAdded] = React.useState(false);
  const [quickViewOpen, setQuickViewOpen] = React.useState(false);
  const addedTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const discountPercent = calcDiscountPercent(
    product.unitPrice,
    product.salePrice
  );
  const hasRealDiscount = discountPercent !== null && product.salePrice != null;
  const displayPrice = hasRealDiscount
    ? (product.salePrice as number)
    : product.unitPrice;

  const isOutOfStock = product.stockQuantity <= 0;
  const isLowStock = product.stockQuantity > 0 && product.stockQuantity <= 10;

  const handleAddToCart = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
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
      1
    );

    setJustAdded(true);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => {
      setJustAdded(false);
      addedTimerRef.current = null;
    }, 1200);

    toast.success(`Đã thêm "${product.name}" vào giỏ hàng`);
  };

  return (
    <>
      <article
        className={cn(
          "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/85 bg-white p-3 transition-all duration-300 hover:-translate-y-1.5 hover:border-teal-300/90 hover:shadow-[0_18px_36px_-16px_rgba(13,148,136,0.28)]",
          className
        )}
      >
        <div className="shine-stage relative block aspect-square w-full overflow-hidden rounded-xl bg-gradient-to-b from-slate-50 via-white to-teal-50/45 p-3.5 transition-colors duration-300 group-hover:from-teal-50/40 group-hover:to-cyan-50/55">
          <Link
            href={`/products/${product.slug}`}
            className="flex h-full w-full items-center justify-center"
          >
            {product.imageUrl && !imgError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt={product.name}
                loading="lazy"
                onError={() => setImgError(true)}
                className="h-full w-full object-contain drop-shadow-[0_8px_14px_rgba(15,23,42,0.1)] transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-2"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-300">
                <Package className="h-12 w-12" aria-hidden="true" />
              </div>
            )}
          </Link>

          {/* Top Badges */}
          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex items-start justify-between gap-1.5">
            <div>
              {hasRealDiscount && (
                <Badge className="rounded-full border-0 bg-gradient-to-r from-orange-500 to-accent px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm shadow-orange-600/25">
                  -{discountPercent}%
                </Badge>
              )}
            </div>
            <div>
              {isOutOfStock ? (
                <Badge
                  variant="destructive"
                  className="border-0 bg-rose-600/95 text-[11px] font-semibold text-white shadow-sm"
                >
                  Hết hàng
                </Badge>
              ) : isLowStock ? (
                <Badge
                  variant="warning"
                  className="border-amber-200/80 bg-amber-50/95 text-[11px] font-semibold text-amber-800 shadow-xs backdrop-blur-xs"
                >
                  Còn ít
                </Badge>
              ) : null}
            </div>
          </div>

          {/* Slide-up Quick View Glass Pill on Hover */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setQuickViewOpen(true);
            }}
            aria-label={`Xem nhanh ${product.name}`}
            className="glass-surface absolute bottom-2.5 left-1/2 z-10 inline-flex -translate-x-1/2 translate-y-2 items-center gap-1.5 rounded-full border border-slate-200/90 px-3 py-1.5 text-[11px] font-semibold text-slate-800 opacity-0 shadow-md transition-all duration-200 hover:border-teal-300 hover:text-primary group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Xem nhanh
          </button>
        </div>

        <div className="mt-3 flex flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
            <span className="truncate">{product.brandName}</span>
            <span className="shrink-0 rounded-md bg-slate-100/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
              {product.unitName}
            </span>
          </div>

          <Link
            href={`/products/${product.slug}`}
            className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug text-slate-900 transition-colors hover:text-primary"
          >
            {product.name}
          </Link>

          <div className="mt-auto pt-3">
            <div className="flex flex-wrap items-baseline gap-2">
              <span
                className={cn(
                  "text-base font-bold tracking-tight tabular-nums",
                  hasRealDiscount ? "text-accent" : "text-primary-hover"
                )}
              >
                {formatVnd(displayPrice)}
              </span>
              {hasRealDiscount && (
                <span className="text-xs text-slate-400 line-through tabular-nums">
                  {formatVnd(product.unitPrice)}
                </span>
              )}
            </div>

            <Button
              type="button"
              variant={isOutOfStock ? "secondary" : "default"}
              size="sm"
              disabled={isOutOfStock}
              onClick={handleAddToCart}
              className={cn(
                "mt-3 w-full rounded-xl font-semibold transition-all duration-200",
                !isOutOfStock &&
                  (justAdded
                    ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-600"
                    : "bg-primary hover:bg-primary-hover")
              )}
            >
              {isOutOfStock ? (
                "Hết hàng"
              ) : justAdded ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Đã thêm
                </>
              ) : (
                <>
                  <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />+
                  Thêm vào giỏ
                </>
              )}
            </Button>
          </div>
        </div>
      </article>

      {quickViewOpen && (
        <ProductQuickViewModal
          product={product}
          open={quickViewOpen}
          onOpenChange={setQuickViewOpen}
        />
      )}
    </>
  );
}
