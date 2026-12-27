"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Flame,
  Package,
  ShieldCheck,
  Sparkles,
  Tag,
  TicketPercent,
  Truck,
  Zap,
} from "lucide-react";
import { calcDiscountPercent, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { ProductDto, VoucherDto } from "@/types/api";

interface HeroShowcaseSliderProps {
  bestSellers: ProductDto[];
  saleProducts: ProductDto[];
  vouchers: VoucherDto[];
}

interface SlideConfig {
  id: string;
  tag: string;
  tagIcon: React.ComponentType<{ className?: string }>;
  titleLead: string;
  titleHighlight: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  gradientClass: string;
  highlightGradient: string;
  orbPrimary: string;
  orbSecondary: string;
  spotlightProducts: ProductDto[];
  spotlightLabel: string;
}

const SLIDE_DURATION_MS = 5500;

export function HeroShowcaseSlider({
  bestSellers,
  saleProducts,
  vouchers,
}: HeroShowcaseSliderProps) {
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const [tilt, setTilt] = React.useState({ x: 0, y: 0 });

  const slides: SlideConfig[] = React.useMemo(() => {
    const pickBest = bestSellers.slice(0, 3);
    const pickSale =
      saleProducts.length > 0 ? saleProducts.slice(0, 3) : bestSellers.slice(2, 5);
    const pickRefresh =
      bestSellers.length >= 4
        ? [bestSellers[1], bestSellers[3], bestSellers[0]].filter(Boolean)
        : bestSellers.slice(0, 3);

    return [
      {
        id: "fresh-cold",
        tag: "Bộ sưu tập Giải Khát · Giao lạnh tận nơi",
        tagIcon: Sparkles,
        titleLead: "Giải nhiệt sảng khoái,",
        titleHighlight: "bật tung năng lượng",
        description:
          "Đồ uống đóng chai & lon chính hãng luôn được bảo quản lạnh chuẩn vị. Đặt nhanh trong 30 giây, giao tận cửa chỉ từ 20 phút.",
        primaryCta: { label: "Khám phá gian hàng", href: "/products" },
        secondaryCta: { label: "Xem sản phẩm bán chạy", href: "/products?sort=best_selling" },
        gradientClass:
          "from-slate-950/95 via-teal-950/88 to-cyan-900/70",
        highlightGradient: "from-teal-300 via-emerald-200 to-cyan-200",
        orbPrimary: "bg-teal-400/25",
        orbSecondary: "bg-cyan-400/20",
        spotlightProducts: pickBest,
        spotlightLabel: "Bán chạy nhất tuần",
      },
      {
        id: "hot-deals",
        tag: "Ưu đãi thật đang mở · Số lượng có hạn",
        tagIcon: Flame,
        titleLead: "Săn deal cực đã,",
        titleHighlight: "giảm sâu từng chai",
        description:
          "Giá khuyến mãi trực tiếp trên sản phẩm kèm mã Voucher áp dụng tức thì tại bước thanh toán. Tiết kiệm tối đa cho mỗi đơn hàng.",
        primaryCta: { label: "Săn ưu đãi ngay", href: "/products?onSaleOnly=true" },
        secondaryCta: { label: "Lấy mã Voucher", href: "#uu-dai" },
        gradientClass:
          "from-slate-950/95 via-orange-950/85 to-amber-900/65",
        highlightGradient: "from-amber-200 via-orange-300 to-rose-200",
        orbPrimary: "bg-orange-400/30",
        orbSecondary: "bg-rose-400/20",
        spotlightProducts: pickSale,
        spotlightLabel: "Đang giảm giá thật",
      },
      {
        id: "daily-energy",
        tag: "Trà thanh mát · Cà phê & Tăng lực",
        tagIcon: Zap,
        titleLead: "Tỉnh táo cả ngày,",
        titleHighlight: "trọn vị tươi ngon",
        description:
          "Từ trà Ô Long thanh nhẹ, cà phê sữa đá đậm đà đến nước tăng lực bùng nổ — chọn nhanh theo tâm trạng, thanh toán COD · VietQR · VNPay.",
        primaryCta: { label: "Chọn theo nhóm đồ uống", href: "#nhom-do-uong" },
        secondaryCta: { label: "Xem tất cả sản phẩm", href: "/products" },
        gradientClass:
          "from-slate-950/95 via-emerald-950/88 to-teal-900/70",
        highlightGradient: "from-emerald-300 via-teal-200 to-lime-200",
        orbPrimary: "bg-emerald-400/25",
        orbSecondary: "bg-teal-300/20",
        spotlightProducts: pickRefresh,
        spotlightLabel: "Gợi ý tươi mát hôm nay",
      },
    ];
  }, [bestSellers, saleProducts]);

  React.useEffect(() => {
    if (paused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [paused, prefersReduced, slides.length]);

  const activeSlide = slides[activeIndex];
  const TagIcon = activeSlide.tagIcon;
  const leadVoucher = vouchers[0] ?? null;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: relX * 16, y: relY * 12 });
  };

  const handleMouseLeave = () => {
    setPaused(false);
    setTilt({ x: 0, y: 0 });
  };

  const heroMainProduct = activeSlide.spotlightProducts[0] ?? null;
  const heroSideProducts = activeSlide.spotlightProducts.slice(1, 3);

  return (
    <section className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8 lg:pt-7">
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative overflow-hidden rounded-[2rem] bg-slate-950 shadow-2xl shadow-teal-950/20"
      >
        {/* Background texture image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/uploads/products/banner.jpg"
          alt="Banner Shop Giải Khát"
          className="absolute inset-0 h-full w-full scale-105 object-cover object-center opacity-35 transition-transform duration-700"
          style={{
            transform: `scale(1.06) translate3d(${-tilt.x * 0.4}px, ${-tilt.y * 0.4}px, 0)`,
          }}
        />

        {/* Animated themed gradient backdrop per slide */}
        <div
          className={cn(
            "absolute inset-0 bg-gradient-to-br transition-colors duration-700",
            activeSlide.gradientClass
          )}
        />

        {/* Ambient floating light orbs */}
        <div
          aria-hidden="true"
          className={cn(
            "animate-orb-pulse pointer-events-none absolute -right-20 -top-24 h-96 w-96 rounded-full blur-3xl transition-colors duration-700",
            activeSlide.orbPrimary
          )}
        />
        <div
          aria-hidden="true"
          className={cn(
            "animate-orb-pulse pointer-events-none absolute -bottom-28 left-1/3 h-80 w-80 rounded-full blur-3xl transition-colors duration-700",
            activeSlide.orbSecondary
          )}
        />

        {/* Subtle geometric grid overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.85) 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />

        {/* Main Slide Content */}
        <div className="relative z-10 grid min-h-[430px] grid-cols-1 items-center gap-8 px-6 pb-16 pt-10 sm:px-10 lg:min-h-[480px] lg:grid-cols-12 lg:px-14 lg:pb-16 lg:pt-12">
          {/* Left Copy Column with AnimatePresence */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSlide.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              >
                <Badge className="mb-4 w-fit rounded-full border border-white/25 bg-white/12 px-3.5 py-1 text-xs font-semibold text-white backdrop-blur-md">
                  <TagIcon
                    className="h-3.5 w-3.5 text-teal-300"
                    aria-hidden="true"
                  />
                  {activeSlide.tag}
                </Badge>

                <h1 className="max-w-xl text-3xl font-bold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-[3.25rem]">
                  {activeSlide.titleLead}{" "}
                  <span
                    className={cn(
                      "bg-gradient-to-r bg-clip-text text-transparent",
                      activeSlide.highlightGradient
                    )}
                  >
                    {activeSlide.titleHighlight}
                  </span>
                </h1>

                <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-200/90 sm:text-base">
                  {activeSlide.description}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Button
                    asChild
                    variant="accent"
                    size="lg"
                    className="btn-shimmer rounded-xl px-6 font-bold shadow-lg shadow-orange-950/35"
                  >
                    <Link href={activeSlide.primaryCta.href}>
                      {activeSlide.primaryCta.label}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="rounded-xl border-white/25 bg-white/10 text-white backdrop-blur-md hover:border-white/45 hover:bg-white/20 hover:text-white"
                  >
                    <Link href={activeSlide.secondaryCta.href}>
                      <Tag className="h-4 w-4" aria-hidden="true" />
                      {activeSlide.secondaryCta.label}
                    </Link>
                  </Button>
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-2 text-xs font-medium text-white/90">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 backdrop-blur-sm">
                    <Truck className="h-3.5 w-3.5 text-teal-300" />
                    Freeship từ 200.000 đ
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 backdrop-blur-sm">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                    Chính hãng 100%
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 backdrop-blur-sm">
                    <CreditCard className="h-3.5 w-3.5 text-orange-300" />
                    COD · VietQR · VNPay
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Interactive 3D Product Stage (Desktop) */}
          <div className="hidden lg:col-span-5 lg:block">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSlide.id}
                initial={{ opacity: 0, scale: 0.92, x: 24 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.94, x: -24 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                className="relative"
                style={{
                  transform: `translate3d(${tilt.x * 0.55}px, ${tilt.y * 0.55}px, 0)`,
                  transition: "transform 0.18s ease-out",
                }}
              >
                {/* Main Featured Bottle/Can Stage */}
                {heroMainProduct ? (
                  <div className="grid grid-cols-12 items-center gap-3">
                    <Link
                      href={`/products/${heroMainProduct.slug}`}
                      className="group col-span-7 rounded-3xl border border-white/20 bg-white/12 p-4 text-white shadow-2xl backdrop-blur-md transition-all duration-300 hover:border-white/40 hover:bg-white/18"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-teal-100">
                          {activeSlide.spotlightLabel}
                        </span>
                        {(() => {
                          const pct = calcDiscountPercent(
                            heroMainProduct.unitPrice,
                            heroMainProduct.salePrice
                          );
                          return pct ? (
                            <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                              -{pct}%
                            </span>
                          ) : null;
                        })()}
                      </div>

                      <div className="shine-stage relative flex aspect-square items-center justify-center rounded-2xl bg-gradient-to-b from-white via-white to-teal-50/90 p-5 shadow-inner">
                        {heroMainProduct.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={heroMainProduct.imageUrl}
                            alt={heroMainProduct.name}
                            className="animate-float-slow h-full w-full object-contain drop-shadow-[0_18px_22px_rgba(15,23,42,0.22)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3"
                          />
                        ) : (
                          <Package className="h-14 w-14 text-slate-300" />
                        )}
                      </div>

                      <p className="mt-3 line-clamp-1 text-sm font-bold text-white">
                        {heroMainProduct.name}
                      </p>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <span className="text-base font-extrabold text-teal-200 tabular-nums">
                          {formatVnd(heroMainProduct.effectivePrice)}
                        </span>
                        <span className="text-[11px] font-medium text-white/75 group-hover:text-white">
                          Xem ngay →
                        </span>
                      </div>
                    </Link>

                    {/* 2 Side Mini Floating Cards */}
                    <div className="col-span-5 flex flex-col gap-3">
                      {heroSideProducts.map((item, idx) => (
                        <Link
                          key={item.id}
                          href={`/products/${item.slug}`}
                          className={cn(
                            "group flex items-center gap-2.5 rounded-2xl border border-white/20 bg-white/12 p-2.5 text-white shadow-lg backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/20",
                            idx === 1 && "animate-float-delayed"
                          )}
                        >
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/95 p-1.5">
                            {item.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-110"
                              />
                            ) : (
                              <Package className="h-6 w-6 text-slate-300" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-semibold leading-snug text-white">
                              {item.name}
                            </p>
                            <p className="mt-1 text-xs font-bold text-teal-200 tabular-nums">
                              {formatVnd(item.effectivePrice)}
                            </p>
                          </div>
                        </Link>
                      ))}

                      {leadVoucher && (
                        <Link
                          href="#uu-dai"
                          className="flex items-center gap-2.5 rounded-2xl border border-orange-300/40 bg-gradient-to-r from-orange-500/25 to-amber-500/20 p-3 text-white backdrop-blur-md transition-all hover:from-orange-500/35 hover:to-amber-500/30"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-400/30 text-orange-100">
                            <TicketPercent className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-mono text-xs font-bold text-orange-100">
                              {leadVoucher.code}
                            </p>
                            <p className="truncate text-[10px] text-white/80">
                              Bấm lấy mã giảm giá
                            </p>
                          </div>
                        </Link>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="h-72 rounded-3xl border border-white/15 bg-white/10 backdrop-blur-md" />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Bottom Slider Controls + Progress Bars */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-4 border-t border-white/10 bg-slate-950/35 px-6 py-3 backdrop-blur-md sm:px-10 lg:px-14">
          <div className="flex flex-1 items-center gap-2 sm:gap-3">
            {slides.map((slide, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Chuyển tới slide ${idx + 1}: ${slide.titleLead}`}
                  className="group flex flex-1 flex-col gap-1.5 text-left cursor-pointer sm:max-w-[190px]"
                >
                  <span
                    className={cn(
                      "hidden truncate text-[11px] font-semibold transition-colors sm:block",
                      isCurrent
                        ? "text-white"
                        : "text-white/55 group-hover:text-white/85"
                    )}
                  >
                    0{idx + 1}. {slide.titleHighlight}
                  </span>
                  <span className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                    {isCurrent && (
                      <motion.span
                        key={`${slide.id}-${paused ? "paused" : "play"}`}
                        initial={{ width: "0%" }}
                        animate={{ width: paused ? "45%" : "100%" }}
                        transition={{
                          duration: paused ? 0.2 : SLIDE_DURATION_MS / 1000,
                          ease: "linear",
                        }}
                        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-teal-300 to-orange-300"
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Slide trước"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-all hover:bg-white/25 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Slide tiếp theo"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-all hover:bg-white/25 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
