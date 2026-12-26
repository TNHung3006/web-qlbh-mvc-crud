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
  Leaf,
  Milk,
  ShieldCheck,
  Sparkles,
  Tag,
  TicketPercent,
  Truck,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, buildQueryString } from "@/lib/api-client";
import { formatDateTime, formatVnd } from "@/lib/format";
import { ProductCard } from "@/components/storefront/ProductCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  PagedResult,
  ProductDto,
  ProductGroupDto,
  VoucherDto,
} from "@/types/api";

function getGroupIcon(nameOrSlug: string) {
  const key = nameOrSlug.toLowerCase();
  if (key.includes("ca-phe") || key.includes("cà phê") || key.includes("coffee")) {
    return Coffee;
  }
  if (key.includes("tra") || key.includes("trà") || key.includes("tea")) {
    return Leaf;
  }
  if (
    key.includes("tang-luc") ||
    key.includes("tăng lực") ||
    key.includes("energy")
  ) {
    return Zap;
  }
  if (
    key.includes("nuoc-suoi") ||
    key.includes("nước suối") ||
    key.includes("khoáng") ||
    key.includes("water")
  ) {
    return Droplets;
  }
  if (key.includes("sua") || key.includes("sữa") || key.includes("milk")) {
    return Milk;
  }
  if (key.includes("yen") || key.includes("yến") || key.includes("dinh dưỡng")) {
    return Sparkles;
  }
  if (key.includes("ngot") || key.includes("ngọt") || key.includes("soda")) {
    return CupSoda;
  }
  return GlassWater;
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
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Không thể sao chép mã, vui lòng chép thủ công.");
    }
  };

  return (
    <div className="flex flex-col justify-between gap-3 rounded-2xl border border-dashed border-orange-300 bg-white p-4 shadow-xs transition-shadow hover:shadow-md sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-accent">
          <TicketPercent className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-orange-100 px-2 py-0.5 font-mono text-xs font-bold tracking-wide text-orange-800">
              {voucher.code}
            </span>
            <span className="text-xs font-bold text-accent">{discountLabel}</span>
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900">
            {voucher.name}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Đơn tối thiểu {formatVnd(voucher.minOrderAmount)} · HSD:{" "}
            {formatDateTime(voucher.endAt)}
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant={copied ? "default" : "accent"}
        size="sm"
        onClick={handleCopy}
        className="shrink-0 rounded-xl font-semibold"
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
  );
}

const TRUST_HIGHLIGHTS = [
  {
    icon: Truck,
    title: "Miễn phí giao hàng",
    description: "Áp dụng cho mọi đơn hàng từ 200.000 đ",
  },
  {
    icon: ShieldCheck,
    title: "Chính hãng 100%",
    description: "Nguồn hàng rõ ràng, hạn sử dụng luôn mới",
  },
  {
    icon: Clock,
    title: "Giao nhanh tận nơi",
    description: "Phục vụ liên tục từ 07:00 đến 22:00 mỗi ngày",
  },
  {
    icon: CreditCard,
    title: "Thanh toán linh hoạt",
    description: "Hỗ trợ COD, chuyển khoản VietQR và VNPay",
  },
];

export default function HomePage() {
  const { data: groups = [], isLoading: loadingGroups } = useQuery({
    queryKey: ["catalog", "groups"],
    queryFn: () => apiClient.get<ProductGroupDto[]>("/api/v1/catalog/groups"),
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
          pageSize: 4,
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
          pageSize: 8,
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
    <div className="pb-16">
      {/* Hero Banner */}
      <section className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8 lg:pt-7">
        <div className="relative overflow-hidden rounded-3xl bg-slate-900 shadow-lg shadow-teal-950/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/uploads/products/banner.jpg"
            alt="Banner Shop Giải Khát"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-60"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-teal-950/75 to-teal-900/30" />

          <div className="relative z-10 flex min-h-[340px] flex-col justify-center px-6 py-12 sm:min-h-[390px] sm:px-10 lg:px-14">
            <Badge className="mb-4 w-fit rounded-full border border-teal-300/30 bg-teal-500/20 px-3 py-1 text-xs font-semibold text-teal-100 backdrop-blur-sm">
              Shop Giải Khát · Đồ uống tươi mát mỗi ngày
            </Badge>
            <h1 className="max-w-2xl text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
              Giải nhiệt sảng khoái,{" "}
              <span className="text-teal-300">giao lạnh tận nơi</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
              Đầy đủ nước ngọt, trà đóng chai, cà phê lon, nước tăng lực và nước
              suối chính hãng. Đặt nhanh online, thanh toán tiện lợi bằng COD,
              VietQR hoặc VNPay.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                asChild
                variant="accent"
                size="lg"
                className="rounded-xl font-bold shadow-md shadow-orange-950/25"
              >
                <Link href="/products">
                  Khám phá ngay
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-xl border-white/30 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20 hover:text-white"
              >
                <Link href="/products?onSaleOnly=true">
                  <Tag className="h-4 w-4" aria-hidden="true" />
                  Xem ưu đãi thật
                </Link>
              </Button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-teal-100/90">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-teal-300" aria-hidden="true" />
                Miễn phí ship từ 200.000 đ
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck
                  className="h-4 w-4 text-teal-300"
                  aria-hidden="true"
                />
                Chính hãng 100%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CreditCard
                  className="h-4 w-4 text-teal-300"
                  aria-hidden="true"
                />
                COD · VietQR · VNPay
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Beverage Group quick-filter grid */}
      <section className="mx-auto mt-10 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-end justify-between gap-4">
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
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:text-primary-hover"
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {groups.map((group) => {
              const Icon = getGroupIcon(`${group.slug} ${group.name}`);
              return (
                <Link
                  key={group.id}
                  href={`/products?groupId=${group.id}`}
                  className="group flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-teal-50/40 hover:shadow-md hover:shadow-teal-950/5"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-slate-800 group-hover:text-primary-hover">
                    {group.name}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Real Offers & Active Vouchers */}
      {showOffersSection && (
        <section className="mx-auto mt-12 max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-orange-200/70 bg-gradient-to-br from-orange-50/80 via-white to-teal-50/50 p-5 sm:p-7">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-bold text-orange-700">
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
                  className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:text-accent-hover"
                >
                  Xem tất cả hàng giảm giá
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>

            {loadingVouchers ? (
              <div className="mb-6 grid grid-cols-1 gap-3 lg:grid-cols-2">
                <Skeleton className="h-24 rounded-2xl" />
                <Skeleton className="h-24 rounded-2xl" />
              </div>
            ) : vouchers.length > 0 ? (
              <div className="mb-6 grid grid-cols-1 gap-3 lg:grid-cols-2">
                {vouchers.map((voucher) => (
                  <VoucherCard key={voucher.id} voucher={voucher} />
                ))}
              </div>
            ) : null}

            {loadingSale ? (
              <ProductGridSkeleton count={4} />
            ) : saleProducts.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                {saleProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : null}
          </div>
        </section>
      )}

      {/* Featured / Best Selling */}
      <section className="mx-auto mt-12 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Sản phẩm nổi bật &amp; Bán chạy
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Các thức uống được khách hàng lựa chọn nhiều nhất tại cửa hàng
            </p>
          </div>
          <Link
            href="/products?sort=best_selling"
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary-hover"
          >
            Xem thêm
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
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
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {bestSellers.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Storefront Trust Highlights */}
      <section className="mx-auto mt-14 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-hover">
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
            );
          })}
        </div>
      </section>
    </div>
  );
}
