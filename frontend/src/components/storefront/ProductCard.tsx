"use client";

import * as React from "react";
import Link from "next/link";
import { ShoppingCart, Package } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

    toast.success(`Đã thêm "${product.name}" vào giỏ hàng`);
  };

  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-teal-950/5",
        className
      )}
    >
      <Link
        href={`/products/${product.slug}`}
        className="relative block aspect-square w-full overflow-hidden rounded-xl bg-slate-50 p-3"
      >
        {product.imageUrl && !imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-300">
            <Package className="h-12 w-12" aria-hidden="true" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1.5">
          <div>
            {hasRealDiscount && (
              <Badge className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
                -{discountPercent}%
              </Badge>
            )}
          </div>
          <div>
            {isOutOfStock ? (
              <Badge
                variant="destructive"
                className="bg-rose-600/95 text-[11px] font-semibold text-white shadow-sm"
              >
                Hết hàng
              </Badge>
            ) : isLowStock ? (
              <Badge
                variant="warning"
                className="bg-amber-100/95 text-[11px] font-semibold text-amber-800 shadow-sm"
              >
                Còn ít
              </Badge>
            ) : null}
          </div>
        </div>
      </Link>

      <div className="mt-3 flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
          <span className="truncate">{product.brandName}</span>
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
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
              "mt-3 w-full rounded-xl font-semibold transition-colors",
              !isOutOfStock && "bg-primary hover:bg-primary-hover"
            )}
          >
            {isOutOfStock ? (
              "Hết hàng"
            ) : (
              <>
                <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />+ Thêm
                vào giỏ
              </>
            )}
          </Button>
        </div>
      </div>
    </article>
  );
}
