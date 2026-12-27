"use client";

import * as React from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { BrandDto } from "@/types/api";

interface BrandMarqueeProps {
  brands: BrandDto[];
}

export function BrandMarquee({ brands }: BrandMarqueeProps) {
  if (!brands || brands.length === 0) return null;

  const items = brands.length < 6 ? [...brands, ...brands, ...brands] : brands;
  const doubled = [...items, ...items];

  return (
    <section
      aria-label="Thương hiệu đồ uống chính hãng"
      className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8"
    >
      <div className="marquee-wrap relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 py-3 shadow-xs">
        {/* Soft fade edges */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent"
        />

        <div className="animate-marquee items-center gap-3">
          {doubled.map((brand, idx) => (
            <Link
              key={`${brand.id}-${idx}`}
              href={`/products?brandId=${brand.id}`}
              className="group inline-flex shrink-0 items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50/80 px-4 py-1.5 text-xs font-semibold text-slate-700 transition-all hover:border-teal-300 hover:bg-teal-50/70 hover:text-teal-800"
            >
              <Sparkles
                className="h-3 w-3 text-teal-500 transition-transform group-hover:rotate-12"
                aria-hidden="true"
              />
              <span>{brand.name}</span>
              {brand.countryName && (
                <span className="text-[10px] font-normal text-slate-400">
                  · {brand.countryName}
                </span>
              )}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
