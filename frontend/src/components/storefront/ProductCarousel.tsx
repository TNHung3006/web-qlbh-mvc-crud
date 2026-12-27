"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProductCard } from "@/components/storefront/ProductCard";
import type { ProductDto } from "@/types/api";

interface ProductCarouselProps {
  products: ProductDto[];
  ariaLabel?: string;
}

export function ProductCarousel({
  products,
  ariaLabel = "Danh sách sản phẩm nổi bật",
}: ProductCarouselProps) {
  const trackRef = React.useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = React.useState(false);
  const [canNext, setCanNext] = React.useState(true);

  const updateScrollState = React.useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 8);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  React.useEffect(() => {
    updateScrollState();
    const el = trackRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);
    return () => {
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, products.length]);

  const scrollByCards = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: direction * distance, behavior: "smooth" });
  };

  if (products.length === 0) return null;

  return (
    <div className="group/carousel relative" aria-label={ariaLabel}>
      {/* Left glass arrow */}
      <button
        type="button"
        onClick={() => scrollByCards(-1)}
        disabled={!canPrev}
        aria-label="Cuộn sản phẩm sang trái"
        className="glass-surface absolute -left-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/90 text-slate-700 shadow-lg transition-all hover:scale-105 hover:border-teal-300 hover:text-primary disabled:pointer-events-none disabled:opacity-0 md:flex cursor-pointer"
      >
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Scrollable snap track */}
      <div
        ref={trackRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-2 pt-1 sm:gap-4"
      >
        {products.map((product) => (
          <div
            key={product.id}
            className="w-[72%] shrink-0 snap-start sm:w-[44%] md:w-[31%] lg:w-[23.5%]"
          >
            <ProductCard product={product} />
          </div>
        ))}
      </div>

      {/* Right glass arrow */}
      <button
        type="button"
        onClick={() => scrollByCards(1)}
        disabled={!canNext}
        aria-label="Cuộn sản phẩm sang phải"
        className="glass-surface absolute -right-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/90 text-slate-700 shadow-lg transition-all hover:scale-105 hover:border-teal-300 hover:text-primary disabled:pointer-events-none disabled:opacity-0 md:flex cursor-pointer"
      >
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
