"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Truck,
  XCircle,
  Zap,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { calcDiscountPercent, formatVnd } from "@/lib/format";
import { useCartStore } from "@/stores/cart-store";
import { ProductCard } from "@/components/storefront/ProductCard";
import {
  FadeIn,
  PageTransition,
  StaggerGrid,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { BrandDto, ProductDetailDto } from "@/types/api";

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = Array.isArray(params?.slug) ? params.slug[0] : params?.slug ?? "";

  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const [quantity, setQuantity] = React.useState(1);
  const [imgError, setImgError] = React.useState(false);
  const [stageTheme, setStageTheme] = React.useState<"pure" | "frost" | "noir">(
    "frost"
  );
  const [zoomState, setZoomState] = React.useState({
    active: false,
    x: 50,
    y: 50,
  });

  const {
    data: product,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["products", "detail", slug],
    queryFn: () =>
      apiClient.get<ProductDetailDto>(
        `/api/v1/products/${encodeURIComponent(slug)}`
      ),
    enabled: Boolean(slug),
  });

  const { data: brands = [] } = useQuery({
    queryKey: ["catalog", "brands"],
    queryFn: () => apiClient.get<BrandDto[]>("/api/v1/catalog/brands"),
    staleTime: 5 * 60_000,
  });

  React.useEffect(() => {
    setQuantity(1);
    setImgError(false);
  }, [slug]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Skeleton className="mb-6 h-4 w-64" />
        <div className="grid grid-cols-1 gap-8 rounded-3xl border border-slate-200 bg-white p-6 lg:grid-cols-2 lg:p-8">
          <Skeleton className="aspect-square w-full rounded-2xl" />
          <div className="space-y-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-9 w-3/4" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-50 text-rose-500">
          <XCircle className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">
          Không tìm thấy sản phẩm
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sản phẩm có thể đã ngừng kinh doanh hoặc đường dẫn không chính xác.
        </p>
        <Button asChild className="mt-6 rounded-xl">
          <Link href="/products">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại danh mục sản phẩm
          </Link>
        </Button>
      </div>
    );
  }

  const brandMeta = brands.find((b) => b.id === product.brandId);
  const discountPercent = calcDiscountPercent(
    product.unitPrice,
    product.salePrice
  );
  const hasRealDiscount = discountPercent !== null && product.salePrice != null;
  const displayPrice = hasRealDiscount
    ? (product.salePrice as number)
    : product.unitPrice;
  const savings = hasRealDiscount ? product.unitPrice - displayPrice : 0;

  const isOutOfStock = product.stockQuantity <= 0;
  const isLowStock = product.stockQuantity > 0 && product.stockQuantity <= 10;
  const relatedProducts = (product.relatedProducts ?? []).slice(0, 4);

  const pushToCart = () => {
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
  };

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    pushToCart();
    toast.success(`Đã thêm ${quantity} × "${product.name}" vào giỏ hàng`);
    setDrawerOpen(true);
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    pushToCart();
    router.push("/checkout");
  };

  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
      >
        <Link href="/" className="hover:text-primary">
          Trang chủ
        </Link>
        <span>/</span>
        <Link href="/products" className="hover:text-primary">
          Sản phẩm
        </Link>
        <span>/</span>
        <Link
          href={`/products?groupId=${product.groupId}`}
          className="hover:text-primary"
        >
          {product.groupName}
        </Link>
        <span>/</span>
        <Link
          href={`/products?categoryId=${product.categoryId}`}
          className="hover:text-primary"
        >
          {product.categoryName}
        </Link>
        <span>/</span>
        <span className="truncate font-medium text-slate-800">
          {product.name}
        </span>
      </nav>

      {/* Main Product Detail Card */}
      <section className="grid grid-cols-1 gap-8 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7 lg:grid-cols-2 lg:gap-10 lg:p-9">
        {/* Interactive Magnifier Image Stage */}
        <div className="flex flex-col gap-3">
          <div
            onMouseEnter={() =>
              setZoomState((prev) => ({ ...prev, active: true }))
            }
            onMouseLeave={() =>
              setZoomState((prev) => ({ ...prev, active: false }))
            }
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.max(
                0,
                Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)
              );
              const y = Math.max(
                0,
                Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)
              );
              setZoomState({ active: true, x, y });
            }}
            className={`group relative flex aspect-square cursor-zoom-in items-center justify-center overflow-hidden rounded-2xl p-6 ring-1 transition-all duration-300 sm:p-10 ${
              stageTheme === "noir"
                ? "bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 ring-slate-800"
                : stageTheme === "frost"
                ? "bg-gradient-to-br from-cyan-50/75 via-white to-teal-50/75 ring-teal-100"
                : "bg-slate-50/90 ring-slate-200/80"
            }`}
          >
            {product.imageUrl && !imgError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt={product.name}
                onError={() => setImgError(true)}
                style={
                  zoomState.active
                    ? {
                        transformOrigin: `${zoomState.x}% ${zoomState.y}%`,
                        transform: "scale(1.95)",
                      }
                    : undefined
                }
                className="h-full w-full object-contain drop-shadow-[0_18px_28px_rgba(15,23,42,0.16)] transition-transform duration-200 ease-out"
              />
            ) : (
              <Package className="h-24 w-24 text-slate-300" aria-hidden="true" />
            )}

            {hasRealDiscount && (
              <Badge className="pointer-events-none absolute left-4 top-4 rounded-full border-0 bg-gradient-to-r from-orange-500 to-accent px-3 py-1 text-sm font-bold text-white shadow-md shadow-orange-600/25">
                -{discountPercent}%
              </Badge>
            )}

            <span className="glass-surface pointer-events-none absolute bottom-3.5 right-3.5 inline-flex items-center gap-1 rounded-full border border-slate-200/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs transition-opacity group-hover:opacity-0">
              <ZoomIn className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Di chuột để phóng đại
            </span>
          </div>

          {/* Interactive Stage Lighting Switcher */}
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/70 bg-slate-50/70 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Nền trưng bày
            </span>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "frost", label: "Băng mát" },
                  { id: "pure", label: "Tinh khiết" },
                  { id: "noir", label: "Tối nổi bật" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStageTheme(opt.id)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition-all cursor-pointer ${
                    stageTheme === opt.id
                      ? "bg-primary text-white shadow-xs"
                      : "bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Info & CTA */}
        <div className="flex flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">{product.categoryName}</Badge>
            <Badge variant="secondary">
              {product.brandName}
              {brandMeta?.countryName ? ` · ${brandMeta.countryName}` : ""}
            </Badge>
          </div>

          <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl">
            {product.name}
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              SKU:{" "}
              <strong className="font-mono text-slate-700">{product.sku}</strong>
            </span>
            {product.soldCount > 0 && (
              <span>
                Đã bán:{" "}
                <strong className="font-semibold text-slate-700 tabular-nums">
                  {product.soldCount}
                </strong>
              </span>
            )}
          </div>

          {/* Price block */}
          <div className="mt-5 rounded-2xl border border-teal-100/80 bg-gradient-to-r from-teal-50/55 via-slate-50 to-orange-50/40 p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline gap-3">
              <span
                className={
                  hasRealDiscount
                    ? "text-3xl font-bold tracking-tight text-accent tabular-nums"
                    : "text-3xl font-bold tracking-tight text-primary-hover tabular-nums"
                }
              >
                {formatVnd(displayPrice)}
              </span>
              {hasRealDiscount && (
                <span className="text-base text-slate-400 line-through tabular-nums">
                  {formatVnd(product.unitPrice)}
                </span>
              )}
              <span className="text-sm font-medium text-muted-foreground">
                / {product.unitName}
              </span>
            </div>
            {hasRealDiscount && savings > 0 && (
              <p className="mt-1.5 text-xs font-semibold text-emerald-700">
                Tiết kiệm {formatVnd(savings)} (-{discountPercent}%)
              </p>
            )}
          </div>

          {/* Real stock status */}
          <div className="mt-4 flex items-center gap-2 text-sm">
            {isOutOfStock ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Tạm hết hàng
              </span>
            ) : isLowStock ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Sắp hết hàng — chỉ còn {product.stockQuantity} {product.unitName}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Còn hàng ({product.stockQuantity} {product.unitName})
              </span>
            )}
          </div>

          {/* Specifications grid */}
          <dl className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-slate-100 bg-white p-4 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Thương hiệu</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {product.brandName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Xuất xứ</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {brandMeta?.countryName ?? "Đang cập nhật"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Đơn vị tính</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {product.unitName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Nhóm đồ uống</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {product.groupName}
              </dd>
            </div>
          </dl>

          {/* Quantity & Actions */}
          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold text-slate-800">
                Số lượng
              </span>
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                <button
                  type="button"
                  aria-label="Giảm số lượng"
                  disabled={isOutOfStock || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-10 w-10 items-center justify-center rounded-l-xl text-slate-700 transition-colors hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, product.stockQuantity)}
                  disabled={isOutOfStock}
                  value={isOutOfStock ? 0 : quantity}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (!Number.isFinite(parsed)) return;
                    setQuantity(
                      Math.max(
                        1,
                        Math.min(product.stockQuantity, Math.floor(parsed))
                      )
                    );
                  }}
                  aria-label="Số lượng mua"
                  className="h-10 w-14 bg-transparent text-center text-sm font-bold text-slate-900 tabular-nums focus:outline-none disabled:opacity-50"
                />
                <button
                  type="button"
                  aria-label="Tăng số lượng"
                  disabled={isOutOfStock || quantity >= product.stockQuantity}
                  onClick={() =>
                    setQuantity((q) => Math.min(product.stockQuantity, q + 1))
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-r-xl text-slate-700 transition-colors hover:bg-slate-200/70 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Button
                type="button"
                size="lg"
                disabled={isOutOfStock}
                onClick={handleAddToCart}
                className="rounded-xl font-bold"
              >
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                {isOutOfStock ? "Hết hàng" : "Thêm vào giỏ"}
              </Button>
              <Button
                type="button"
                variant="accent"
                size="lg"
                disabled={isOutOfStock}
                onClick={handleBuyNow}
                className="btn-shimmer rounded-xl font-bold"
              >
                <Zap className="h-4 w-4" aria-hidden="true" />
                Mua ngay
              </Button>
            </div>
          </div>

          {/* Perks */}
          <div className="mt-6 grid grid-cols-1 gap-2 border-t border-slate-100 pt-5 text-xs text-muted-foreground sm:grid-cols-3">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
              Miễn phí ship từ 200k
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              Chính hãng 100%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CreditCard
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              COD / VietQR / VNPay
            </span>
          </div>
        </div>
      </section>

      {/* Description */}
      <FadeIn className="mt-8 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
        <h2 className="text-lg font-bold text-slate-900">Mô tả sản phẩm</h2>
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {product.description?.trim()
            ? product.description
            : `${product.name} — sản phẩm thuộc nhóm ${product.groupName} từ thương hiệu ${product.brandName}, đóng gói chuẩn ${product.unitName}. Bảo quản nơi khô ráo, thoáng mát và ngon hơn khi uống lạnh.`}
        </p>
      </FadeIn>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <FadeIn className="mt-10">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Sản phẩm cùng loại
            </h2>
            <Link
              href={`/products?categoryId=${product.categoryId}`}
              className="text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
            >
              Xem tất cả
            </Link>
          </div>
          <StaggerGrid className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {relatedProducts.map((related) => (
              <StaggerItem key={related.id}>
                <ProductCard product={related} />
              </StaggerItem>
            ))}
          </StaggerGrid>
        </FadeIn>
      )}
    </PageTransition>
  );
}
