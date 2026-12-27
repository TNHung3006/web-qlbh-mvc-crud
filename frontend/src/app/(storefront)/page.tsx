"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  Clock,
  Coffee,
  Copy,
  CreditCard,
  CupSoda,
  Droplets,
  Flame,
  GlassWater,
  LayoutGrid,
  Leaf,
  Milk,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TicketPercent,
  Truck,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, buildQueryString } from "@/lib/api-client";
import { formatDateTime, formatVnd } from "@/lib/format";
import { ProductCard } from "@/components/storefront/ProductCard";
import { HeroShowcaseSlider } from "@/components/storefront/HeroShowcaseSlider";
import { BrandMarquee } from "@/components/storefront/BrandMarquee";
import { MoodBentoShowcase } from "@/components/storefront/MoodBentoShowcase";
import { ProductCarousel } from "@/components/storefront/ProductCarousel";
import {
  FadeIn,
  PageTransition,
  StaggerGrid,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type {
  BrandDto,
  PagedResult,
  ProductDto,
  ProductGroupDto,
  VoucherDto,
} from "@/types/api";

interface GroupTheme {
  icon: React.ComponentType<{ className?: string }>;
  badgeBg: string;
  badgeText: string;
  hoverBorder: string;
}

function getGroupTheme(nameOrSlug: string): GroupTheme {
  const key = nameOrSlug.toLowerCase();
  if (key.includes("ca-phe") || key.includes("cà phê") || key.includes("coffee")) {
    return {
      icon: Coffee,
      badgeBg: "bg-amber-100/80 group-hover:bg-amber-600",
      badgeText: "text-amber-800 group-hover:text-white",
      hoverBorder: "hover:border-amber-300/80",
    };
  }
  if (key.includes("tra") || key.includes("trà") || key.includes("tea")) {
    return {
      icon: Leaf,
      badgeBg: "bg-emerald-100/80 group-hover:bg-emerald-600",
      badgeText: "text-emerald-700 group-hover:text-white",
      hoverBorder: "hover:border-emerald-300/80",
    };
  }
  if (
    key.includes("tang-luc") ||
    key.includes("tăng lực") ||
    key.includes("energy")
  ) {
    return {
      icon: Zap,
      badgeBg: "bg-orange-100/85 group-hover:bg-orange-500",
      badgeText: "text-orange-700 group-hover:text-white",
      hoverBorder: "hover:border-orange-300/80",
    };
  }
  if (
    key.includes("nuoc-suoi") ||
    key.includes("nước suối") ||
    key.includes("khoáng") ||
    key.includes("water")
  ) {
    return {
      icon: Droplets,
      badgeBg: "bg-sky-100/85 group-hover:bg-sky-600",
      badgeText: "text-sky-700 group-hover:text-white",
      hoverBorder: "hover:border-sky-300/80",
    };
  }
  if (key.includes("sua") || key.includes("sữa") || key.includes("milk")) {
    return {
      icon: Milk,
      badgeBg: "bg-indigo-100/80 group-hover:bg-indigo-600",
      badgeText: "text-indigo-700 group-hover:text-white",
      hoverBorder: "hover:border-indigo-300/80",
    };
  }
  if (key.includes("yen") || key.includes("yến") || key.includes("dinh dưỡng")) {
    return {
      icon: Sparkles,
      badgeBg: "bg-violet-100/80 group-hover:bg-violet-600",
      badgeText: "text-violet-700 group-hover:text-white",
      hoverBorder: "hover:border-violet-300/80",
    };
  }
  if (key.includes("ngot") || key.includes("ngọt") || key.includes("soda")) {
    return {
      icon: CupSoda,
      badgeBg: "bg-rose-100/80 group-hover:bg-rose-600",
      badgeText: "text-rose-700 group-hover:text-white",
      hoverBorder: "hover:border-rose-300/80",
    };
  }
  return {
    icon: GlassWater,
    badgeBg: "bg-teal-100/80 group-hover:bg-primary",
    badgeText: "text-teal-800 group-hover:text-white",
    hoverBorder: "hover:border-teal-300/80",
  };
}

function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-slate-200/80 bg-white p-3"
        >
          <Skeleton className="aspect-square w-full rounded-xl" />
          <Skeleton className="mt-3 h-3 w-1/2" />
          <Skeleton className="mt-2 h-4 w-full" />
          <Skeleton className="mt-1 h-4 w-2/3" />
          <Skeleton className="mt-3 h-5 w-1/2" />
          <Skeleton className="mt-3 h-8 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

function VoucherCard({ voucher }: { voucher: VoucherDto }) {
  const [copied, setCopied] = React.useState(false);
  const copyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const discountLabel =
    voucher.discountType === "Percentage"
      ? `Giảm ${voucher.discountValue}%${
          voucher.maxDiscountAmount != null
            ? ` (tối đa ${formatVnd(voucher.maxDiscountAmount)})`
            : ""
        }`
      : `Giảm ${formatVnd(voucher.discountValue)}`;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(voucher.code);
      } else {
        const input = document.createElement("textarea");
        input.value = voucher.code;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
      toast.success(`Đã sao chép mã ${voucher.code}`);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      toast.error("Không thể sao chép mã, vui lòng chép thủ công.");
    }
  };

  return (
    <div className="voucher-ticket flex flex-col justify-between gap-3 rounded-2xl border border-orange-200/80 bg-white p-4 pl-5 pr-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-start gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-100 to-amber-50 text-accent ring-1 ring-orange-200/70">
          <TicketPercent className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-orange-100/90 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-orange-800">
              {voucher.code}
            </span>
            <span className="text-xs font-bold text-accent">{discountLabel}</span>
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900">
            {voucher.name}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            Đơn tối thiểu {formatVnd(voucher.minOrderAmount)} · HSD:{" "}
            {formatDateTime(voucher.endAt)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center sm:border-l sm:border-dashed sm:border-orange-200 sm:pl-4">
        <Button
          type="button"
          variant={copied ? "default" : "accent"}
          size="sm"
          onClick={handleCopy}
          className={cn(
            "w-full rounded-xl font-semibold sm:w-auto",
            copied && "bg-emerald-600 hover:bg-emerald-600"
          )}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Đã sao chép
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Sao chép mã
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

const TRUST_HIGHLIGHTS = [
  {
    icon: Truck,
    title: "Miễn phí giao hàng",
    description: "Áp dụng cho mọi đơn hàng từ 200.000 đ",
    tone: "bg-teal-50 text-teal-700",
  },
  {
    icon: ShieldCheck,
    title: "Chính hãng 100%",
    description: "Nguồn hàng rõ ràng, hạn sử dụng luôn mới",
    tone: "bg-emerald-50 text-emerald-700",
  },
  {
    icon: Clock,
    title: "Giao nhanh tận nơi",
    description: "Phục vụ liên tục từ 07:00 đến 22:00 mỗi ngày",
    tone: "bg-sky-50 text-sky-700",
  },
  {
    icon: CreditCard,
    title: "Thanh toán linh hoạt",
    description: "Hỗ trợ COD, chuyển khoản VietQR và VNPay",
    tone: "bg-orange-50 text-orange-700",
  },
];

export default function HomePage() {
  const [bestSellerView, setBestSellerView] = React.useState<"slider" | "grid">(
    "slider"
  );

  const { data: groups = [], isLoading: loadingGroups } = useQuery({
    queryKey: ["catalog", "groups"],
    queryFn: () => apiClient.get<ProductGroupDto[]>("/api/v1/catalog/groups"),
    staleTime: 5 * 60_000,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ["catalog", "brands"],
    queryFn: () => apiClient.get<BrandDto[]>("/api/v1/catalog/brands"),
    staleTime: 5 * 60_000,
  });

  const { data: vouchers = [], isLoading: loadingVouchers } = useQuery({
    queryKey: ["vouchers", "active"],
    queryFn: () => apiClient.get<VoucherDto[]>("/api/v1/vouchers/active"),
    staleTime: 60_000,
  });

  const { data: saleResult, isLoading: loadingSale } = useQuery({
    queryKey: ["products", "home-sale"],
    queryFn: () =>
      apiClient.get<PagedResult<ProductDto>>(
        `/api/v1/products${buildQueryString({
          onSaleOnly: true,
          pageSize: 8,
          sort: "newest",
        })}`
      ),
    staleTime: 60_000,
  });

  const { data: bestSellerResult, isLoading: loadingBestSellers } = useQuery({
    queryKey: ["products", "home-best-sellers"],
    queryFn: () =>
      apiClient.get<PagedResult<ProductDto>>(
        `/api/v1/products${buildQueryString({
          sort: "best_selling",
          pageSize: 12,
        })}`
      ),
    staleTime: 60_000,
  });

  const saleProducts = saleResult?.items ?? [];
  const bestSellers = bestSellerResult?.items ?? [];
  const showOffersSection =
    loadingVouchers ||
    loadingSale ||
    vouchers.length > 0 ||
    saleProducts.length > 0;

  return (
    <PageTransition className="pb-16">
      {/* 1. Interactive 3-Slide Hero Showcase with Mouse Parallax & Progress Bars */}
      <HeroShowcaseSlider
        bestSellers={bestSellers}
        saleProducts={saleProducts}
        vouchers={vouchers}
      />

      {/* 2. Infinite Brand Marquee */}
      <BrandMarquee brands={brands} />

      {/* 3. Beverage Group quick-filter grid */}
      <FadeIn className="mx-auto mt-10 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          id="nhom-do-uong"
          className="mb-5 flex items-end justify-between gap-4"
        >
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Nhóm đồ uống
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Chọn nhanh theo loại thức uống bạn yêu thích
            </p>
          </div>
          <Link
            href="/products"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
          >
            Tất cả
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {loadingGroups ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-24 rounded-2xl" />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-sm text-muted-foreground">
            Chưa có nhóm đồ uống nào.
          </div>
        ) : (
          <StaggerGrid className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {groups.map((group) => {
              const theme = getGroupTheme(`${group.slug} ${group.name}`);
              const Icon = theme.icon;
              return (
                <StaggerItem key={group.id}>
                  <Link
                    href={`/products?groupId=${group.id}`}
                    className={cn(
                      "group flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-4 text-center shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-md",
                      theme.hoverBorder
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-200 group-hover:scale-110 group-hover:-rotate-3",
                        theme.badgeBg,
                        theme.badgeText
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold text-slate-800 transition-colors group-hover:text-slate-950">
                      {group.name}
                    </span>
                  </Link>
                </StaggerItem>
              );
            })}
          </StaggerGrid>
        )}
      </FadeIn>

      {/* 4. Asymmetric Mood Bento Showcase */}
      <FadeIn delay={0.04}>
        <MoodBentoShowcase groups={groups} products={bestSellers} />
      </FadeIn>

      {/* 5. Real Offers & Active Vouchers */}
      {showOffersSection && (
        <FadeIn
          delay={0.05}
          className="mx-auto mt-12 max-w-7xl px-4 sm:px-6 lg:px-8"
        >
          <div
            id="uu-dai"
            className="fresh-mesh-bg rounded-[1.75rem] border border-orange-200/70 bg-white/95 p-5 shadow-xs sm:p-7"
          >
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-orange-200/80 bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  Ưu đãi thật đang áp dụng
                </div>
                <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  Ưu đãi đang mở &amp; Mã giảm giá
                </h2>
              </div>
              {saleProducts.length > 0 && (
                <Link
                  href="/products?onSaleOnly=true"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-accent transition-colors hover:text-accent-hover"
                >
                  Xem tất cả hàng giảm giá
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>

            {loadingVouchers ? (
              <div className="mb-6 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                <Skeleton className="h-24 rounded-2xl" />
                <Skeleton className="h-24 rounded-2xl" />
              </div>
            ) : vouchers.length > 0 ? (
              <div className="mb-6 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                {vouchers.map((voucher) => (
                  <VoucherCard key={voucher.id} voucher={voucher} />
                ))}
              </div>
            ) : null}

            {loadingSale ? (
              <ProductGridSkeleton count={4} />
            ) : saleProducts.length > 0 ? (
              <ProductCarousel
                products={saleProducts}
                ariaLabel="Slide sản phẩm đang giảm giá"
              />
            ) : null}
          </div>
        </FadeIn>
      )}

      {/* 6. Featured / Best Selling with Interactive Slider / Grid Switch */}
      <FadeIn
        delay={0.08}
        className="mx-auto mt-12 max-w-7xl px-4 sm:px-6 lg:px-8"
      >
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Sản phẩm nổi bật &amp; Bán chạy
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Các thức uống được khách hàng lựa chọn nhiều nhất — di chuột lên
              ảnh để Xem nhanh
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-0.5 text-xs shadow-xs">
              <button
                type="button"
                onClick={() => setBestSellerView("slider")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition-colors cursor-pointer",
                  bestSellerView === "slider"
                    ? "bg-primary text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Slide ngang
              </button>
              <button
                type="button"
                onClick={() => setBestSellerView("grid")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition-colors cursor-pointer",
                  bestSellerView === "grid"
                    ? "bg-primary text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Lưới
              </button>
            </div>
            <Link
              href="/products?sort=best_selling"
              className="inline-flex items-center gap-1 pl-2 text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
            >
              Xem thêm
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {loadingBestSellers ? (
          <ProductGridSkeleton count={8} />
        ) : bestSellers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              Hiện chưa có sản phẩm nào đang mở bán.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/products">Mở danh mục sản phẩm</Link>
            </Button>
          </div>
        ) : bestSellerView === "slider" ? (
          <ProductCarousel
            products={bestSellers}
            ariaLabel="Slide sản phẩm bán chạy"
          />
        ) : (
          <StaggerGrid className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {bestSellers.slice(0, 8).map((product) => (
              <StaggerItem key={product.id}>
                <ProductCard product={product} />
              </StaggerItem>
            ))}
          </StaggerGrid>
        )}
      </FadeIn>

      {/* 7. Storefront Trust Highlights */}
      <FadeIn
        delay={0.1}
        className="mx-auto mt-14 max-w-7xl px-4 sm:px-6 lg:px-8"
      >
        <StaggerGrid className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <StaggerItem key={item.title}>
                <div className="flex h-full items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-200/80 hover:shadow-md">
                  <span
                    className={cn(
                      "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                      item.tone
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerGrid>
      </FadeIn>
    </PageTransition>
  );
}
