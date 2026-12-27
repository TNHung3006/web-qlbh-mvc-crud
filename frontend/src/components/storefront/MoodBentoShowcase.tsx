"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Flame, Leaf, Sparkles, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProductDto, ProductGroupDto } from "@/types/api";

interface MoodBentoShowcaseProps {
  groups: ProductGroupDto[];
  products: ProductDto[];
}

export function MoodBentoShowcase({
  groups,
  products,
}: MoodBentoShowcaseProps) {
  if (products.length === 0) return null;

  const findGroup = (keywords: string[]) =>
    groups.find((g) => {
      const hay = `${g.slug} ${g.name}`.toLowerCase();
      return keywords.some((k) => hay.includes(k));
    });

  const findProductByKeywords = (keywords: string[], fallbackIdx: number) =>
    products.find((p) => {
      const hay = `${p.name} ${p.groupName} ${p.categoryName}`.toLowerCase();
      return keywords.some((k) => hay.includes(k));
    }) ?? products[fallbackIdx % products.length];

  const energyGroup = findGroup(["tang-luc", "tăng lực", "ca-phe", "cà phê"]);
  const teaGroup = findGroup(["tra", "trà"]);
  const sodaGroup = findGroup(["ngot", "ngọt", "soda"]);

  const heroDrink = findProductByKeywords(["coca", "pepsi", "7up", "ngọt"], 0);
  const energyDrink = findProductByKeywords(["redbull", "sting", "cà phê", "tăng lực"], 1);
  const teaDrink = findProductByKeywords(["trà", "c2", "ô long", "latte"], 2);
  const nutritionDrink = findProductByKeywords(["yến", "sữa", "suối", "khoáng"], 3);

  const cards = [
    {
      key: "refresh",
      span: "lg:col-span-6 lg:row-span-2 min-h-[290px]",
      badge: "Giải nhiệt tức thì",
      icon: Flame,
      title: "Sảng khoái bùng vị mát lạnh",
      subtitle:
        "Nước ngọt có gas & soda ướp lạnh sâu — hoàn hảo cho bữa ăn ngon và tụ tập bạn bè.",
      href: sodaGroup ? `/products?groupId=${sodaGroup.id}` : "/products",
      image: heroDrink?.imageUrl ?? "/uploads/products/Coca_Cola.jpg",
      imageAlt: heroDrink?.name ?? "Nước giải khát có gas",
      bg: "from-teal-700 via-teal-600 to-cyan-600 text-white",
      badgeCls: "bg-white/20 text-white border-white/25",
      large: true,
    },
    {
      key: "energy",
      span: "lg:col-span-6 min-h-[165px]",
      badge: "Bật năng lượng",
      icon: Zap,
      title: "Tỉnh táo làm việc & học tập",
      subtitle: "Cà phê lon & nước tăng lực nạp pin tức thì.",
      href: energyGroup
        ? `/products?groupId=${energyGroup.id}`
        : "/products?sort=best_selling",
      image: energyDrink?.imageUrl ?? "/uploads/products/Redbull.jpg",
      imageAlt: energyDrink?.name ?? "Nước tăng lực",
      bg: "from-orange-500 via-amber-500 to-orange-600 text-white",
      badgeCls: "bg-white/20 text-white border-white/25",
      large: false,
    },
    {
      key: "tea",
      span: "lg:col-span-3 min-h-[175px]",
      badge: "Thanh mát",
      icon: Leaf,
      title: "Trà xanh & Ô Long",
      subtitle: "Nhẹ bụng, dịu ngọt tự nhiên.",
      href: teaGroup ? `/products?groupId=${teaGroup.id}` : "/products",
      image: teaDrink?.imageUrl ?? "/uploads/products/TraOLong.jpg",
      imageAlt: teaDrink?.name ?? "Trà đóng chai",
      bg: "from-emerald-50 via-teal-50/70 to-white text-slate-900 border border-emerald-200/80",
      badgeCls: "bg-emerald-100 text-emerald-800 border-emerald-200/70",
      large: false,
      light: true,
    },
    {
      key: "deals",
      span: "lg:col-span-3 min-h-[175px]",
      badge: "Bổ dưỡng & Ưu đãi",
      icon: Sparkles,
      title: "Săn hàng giảm giá",
      subtitle: "Nước yến, sữa & deal thật hôm nay.",
      href: "/products?onSaleOnly=true",
      image: nutritionDrink?.imageUrl ?? "/uploads/products/NuocYen.jpg",
      imageAlt: nutritionDrink?.name ?? "Đồ uống ưu đãi",
      bg: "from-rose-50 via-orange-50/80 to-white text-slate-900 border border-orange-200/80",
      badgeCls: "bg-orange-100 text-orange-800 border-orange-200/70",
      large: false,
      light: true,
    },
  ];

  return (
    <section className="mx-auto mt-12 max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-primary">
            Gợi ý theo khoảnh khắc
          </span>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Hôm nay bạn muốn uống gì?
          </h2>
        </div>
        <Link
          href="/products"
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
        >
          Xem toàn bộ menu
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.key}
              href={card.href}
              className={cn(
                "shine-stage group relative flex overflow-hidden rounded-3xl bg-gradient-to-br p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl sm:p-6",
                card.bg,
                card.span
              )}
            >
              {/* Soft glow accent */}
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -right-10 -bottom-10 h-44 w-44 rounded-full blur-2xl transition-transform duration-500 group-hover:scale-125",
                  card.light ? "bg-teal-300/20" : "bg-white/20"
                )}
              />

              <div
                className={cn(
                  "relative z-10 flex flex-col justify-between",
                  card.large ? "max-w-[62%]" : "max-w-[65%]"
                )}
              >
                <div>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-xs",
                      card.badgeCls
                    )}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    {card.badge}
                  </span>
                  <h3
                    className={cn(
                      "mt-3 font-bold leading-snug tracking-tight",
                      card.large ? "text-2xl sm:text-3xl" : "text-lg"
                    )}
                  >
                    {card.title}
                  </h3>
                  <p
                    className={cn(
                      "mt-1.5 text-xs leading-relaxed sm:text-sm",
                      card.light ? "text-slate-600" : "text-white/85"
                    )}
                  >
                    {card.subtitle}
                  </p>
                </div>

                <span
                  className={cn(
                    "mt-4 inline-flex w-fit items-center gap-1 text-xs font-bold transition-transform duration-200 group-hover:translate-x-1",
                    card.light ? "text-primary-hover" : "text-white"
                  )}
                >
                  Khám phá ngay
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>

              {/* Floating product image */}
              <div
                className={cn(
                  "pointer-events-none absolute right-3 bottom-3 flex items-center justify-center rounded-2xl bg-white/95 p-2.5 shadow-lg transition-all duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3",
                  card.large
                    ? "h-40 w-40 sm:right-6 sm:bottom-6 sm:h-48 sm:w-48 sm:p-4"
                    : "h-24 w-24 sm:right-4 sm:bottom-4 sm:h-28 sm:w-28"
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={card.image}
                  alt={card.imageAlt}
                  loading="lazy"
                  className="h-full w-full object-contain drop-shadow-md"
                />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
