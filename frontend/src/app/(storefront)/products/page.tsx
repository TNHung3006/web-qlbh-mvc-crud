"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  PackageOpen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { apiClient, buildQueryString } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { ProductCard } from "@/components/storefront/ProductCard";
import {
  PageTransition,
  StaggerGrid,
  StaggerItem,
} from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type {
  BrandDto,
  CategoryDto,
  PagedResult,
  ProductDto,
  ProductGroupDto,
} from "@/types/api";

const PAGE_SIZE = 12;

const SORT_OPTIONS = [
  { value: "newest", label: "Mới nhất" },
  { value: "best_selling", label: "Bán chạy" },
  { value: "price_asc", label: "Giá thấp → cao" },
  { value: "price_desc", label: "Giá cao → thấp" },
];

function parsePositiveInt(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

function parseNonNegativeNumber(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

function buildPageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: (number | "...")[] = [1];
  if (current > 3) pages.push("...");
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}

function CatalogContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const search = searchParams.get("search") ?? "";
  const groupId = parsePositiveInt(searchParams.get("groupId"));
  const categoryId = parsePositiveInt(searchParams.get("categoryId"));
  const brandId = parsePositiveInt(searchParams.get("brandId"));
  const minPrice = parseNonNegativeNumber(searchParams.get("minPrice"));
  const maxPrice = parseNonNegativeNumber(searchParams.get("maxPrice"));
  const onSaleOnly = searchParams.get("onSaleOnly") === "true";
  const inStockOnly = searchParams.get("inStockOnly") === "true";
  const sort = searchParams.get("sort") || "newest";
  const page = parsePositiveInt(searchParams.get("page")) ?? 1;

  const [mobileFilterOpen, setMobileFilterOpen] = React.useState(false);
  const [minPriceDraft, setMinPriceDraft] = React.useState(
    minPrice != null ? String(minPrice) : ""
  );
  const [maxPriceDraft, setMaxPriceDraft] = React.useState(
    maxPrice != null ? String(maxPrice) : ""
  );

  React.useEffect(() => {
    setMinPriceDraft(minPrice != null ? String(minPrice) : "");
  }, [minPrice]);

  React.useEffect(() => {
    setMaxPriceDraft(maxPrice != null ? String(maxPrice) : "");
  }, [maxPrice]);

  const updateParams = React.useCallback(
    (patch: Record<string, string | number | boolean | null | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (
          value === undefined ||
          value === null ||
          value === "" ||
          value === false
        ) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      }
      if (!("page" in patch)) {
        next.delete("page");
      }
      const qs = next.toString();
      router.replace(qs ? `/products?${qs}` : "/products", { scroll: true });
    },
    [router, searchParams]
  );

  const clearAllFilters = () => {
    setMinPriceDraft("");
    setMaxPriceDraft("");
    router.replace("/products", { scroll: true });
  };

  const { data: groups = [] } = useQuery({
    queryKey: ["catalog", "groups"],
    queryFn: () => apiClient.get<ProductGroupDto[]>("/api/v1/catalog/groups"),
    staleTime: 5 * 60_000,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["catalog", "categories", groupId ?? "all"],
    queryFn: () =>
      apiClient.get<CategoryDto[]>(
        `/api/v1/catalog/categories${buildQueryString({ groupId })}`
      ),
    staleTime: 5 * 60_000,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ["catalog", "brands"],
    queryFn: () => apiClient.get<BrandDto[]>("/api/v1/catalog/brands"),
    staleTime: 5 * 60_000,
  });

  const queryParamsObj = {
    search: search.trim() || undefined,
    groupId,
    categoryId,
    brandId,
    minPrice,
    maxPrice,
    onSaleOnly: onSaleOnly ? true : undefined,
    inStockOnly: inStockOnly ? true : undefined,
    sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const {
    data: productResult,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ["products", "list", queryParamsObj],
    queryFn: () =>
      apiClient.get<PagedResult<ProductDto>>(
        `/api/v1/products${buildQueryString(queryParamsObj)}`
      ),
  });

  const products = productResult?.items ?? [];
  const totalCount = productResult?.totalCount ?? 0;
  const totalPages = productResult?.totalPages ?? 1;

  const activeGroup = groups.find((g) => g.id === groupId);
  const activeCategory = categories.find((c) => c.id === categoryId);
  const activeBrand = brands.find((b) => b.id === brandId);

  const activeFilterChips: { key: string; label: string; onRemove: () => void }[] =
    [];
  if (search.trim()) {
    activeFilterChips.push({
      key: "search",
      label: `Từ khóa: "${search.trim()}"`,
      onRemove: () => updateParams({ search: null }),
    });
  }
  if (groupId) {
    activeFilterChips.push({
      key: "groupId",
      label: `Nhóm: ${activeGroup?.name ?? `#${groupId}`}`,
      onRemove: () => updateParams({ groupId: null, categoryId: null }),
    });
  }
  if (categoryId) {
    activeFilterChips.push({
      key: "categoryId",
      label: `Loại: ${activeCategory?.name ?? `#${categoryId}`}`,
      onRemove: () => updateParams({ categoryId: null }),
    });
  }
  if (brandId) {
    activeFilterChips.push({
      key: "brandId",
      label: `Hãng: ${activeBrand?.name ?? `#${brandId}`}`,
      onRemove: () => updateParams({ brandId: null }),
    });
  }
  if (minPrice != null) {
    activeFilterChips.push({
      key: "minPrice",
      label: `Giá từ ${formatVnd(minPrice)}`,
      onRemove: () => updateParams({ minPrice: null }),
    });
  }
  if (maxPrice != null) {
    activeFilterChips.push({
      key: "maxPrice",
      label: `Giá đến ${formatVnd(maxPrice)}`,
      onRemove: () => updateParams({ maxPrice: null }),
    });
  }
  if (onSaleOnly) {
    activeFilterChips.push({
      key: "onSaleOnly",
      label: "Đang giảm giá",
      onRemove: () => updateParams({ onSaleOnly: null }),
    });
  }
  if (inStockOnly) {
    activeFilterChips.push({
      key: "inStockOnly",
      label: "Chỉ hiện còn hàng",
      onRemove: () => updateParams({ inStockOnly: null }),
    });
  }

  const handleApplyPrice = (e: React.FormEvent) => {
    e.preventDefault();
    const min = minPriceDraft.trim() === "" ? null : Number(minPriceDraft);
    const max = maxPriceDraft.trim() === "" ? null : Number(maxPriceDraft);
    updateParams({
      minPrice: min != null && Number.isFinite(min) && min >= 0 ? min : null,
      maxPrice: max != null && Number.isFinite(max) && max >= 0 ? max : null,
    });
    setMobileFilterOpen(false);
  };

  const filterForm = (
    <div className="space-y-6">
      {/* Group */}
      <div className="space-y-2">
        <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Nhóm đồ uống
        </Label>
        <Select
          value={groupId ? String(groupId) : "all"}
          onValueChange={(val) =>
            updateParams({
              groupId: val === "all" ? null : Number(val),
              categoryId: null,
            })
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Tất cả nhóm" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả nhóm</SelectItem>
            {groups.map((group) => (
              <SelectItem key={group.id} value={String(group.id)}>
                {group.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Category */}
      <div className="space-y-2">
        <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Loại sản phẩm
        </Label>
        <Select
          value={categoryId ? String(categoryId) : "all"}
          onValueChange={(val) =>
            updateParams({
              categoryId: val === "all" ? null : Number(val),
            })
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Tất cả loại" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả loại</SelectItem>
            {categories.map((cat) => (
              <SelectItem key={cat.id} value={String(cat.id)}>
                {cat.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Brand */}
      <div className="space-y-2">
        <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Thương hiệu
        </Label>
        <Select
          value={brandId ? String(brandId) : "all"}
          onValueChange={(val) =>
            updateParams({
              brandId: val === "all" ? null : Number(val),
            })
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Tất cả hãng" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả hãng</SelectItem>
            {brands.map((brand) => (
              <SelectItem key={brand.id} value={String(brand.id)}>
                {brand.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Price range */}
      <form onSubmit={handleApplyPrice} className="space-y-2">
        <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Khoảng giá (VNĐ)
        </Label>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            min={0}
            step={1000}
            placeholder="Từ"
            aria-label="Giá tối thiểu"
            value={minPriceDraft}
            onChange={(e) => setMinPriceDraft(e.target.value)}
          />
          <Input
            type="number"
            min={0}
            step={1000}
            placeholder="Đến"
            aria-label="Giá tối đa"
            value={maxPriceDraft}
            onChange={(e) => setMaxPriceDraft(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          variant="outline"
          size="sm"
          className="w-full rounded-lg"
        >
          Áp dụng khoảng giá
        </Button>
      </form>

      {/* Checkboxes */}
      <div className="space-y-3 border-t border-slate-100 pt-4">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={onSaleOnly}
            onChange={(e) =>
              updateParams({ onSaleOnly: e.target.checked ? true : null })
            }
            className="h-4 w-4 rounded border-slate-300 accent-accent"
          />
          <span>Chỉ hiện đang giảm giá</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) =>
              updateParams({ inStockOnly: e.target.checked ? true : null })
            }
            className="h-4 w-4 rounded border-slate-300 accent-primary"
          />
          <span>Chỉ hiện còn hàng</span>
        </label>
      </div>

      {activeFilterChips.length > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            clearAllFilters();
            setMobileFilterOpen(false);
          }}
          className="w-full text-rose-600 hover:bg-rose-50 hover:text-rose-700"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Xóa tất cả bộ lọc
        </Button>
      )}
    </div>
  );

  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header breadcrumb & title */}
      <div className="fresh-mesh-bg mb-6 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
          <Link href="/" className="hover:text-primary">
            Trang chủ
          </Link>
          <span className="mx-1.5">/</span>
          <span className="font-medium text-slate-800">Sản phẩm</span>
        </nav>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {activeCategory
                ? activeCategory.name
                : activeGroup
                ? activeGroup.name
                : onSaleOnly
                ? "Ưu đãi đang giảm giá"
                : "Tất cả đồ uống"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isLoading
                ? "Đang tải danh sách sản phẩm..."
                : `Tìm thấy ${totalCount} sản phẩm`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl lg:hidden"
              onClick={() => setMobileFilterOpen(true)}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Bộ lọc
              {activeFilterChips.length > 0 && (
                <Badge variant="default" className="ml-1 px-1.5 py-0 text-[10px]">
                  {activeFilterChips.length}
                </Badge>
              )}
            </Button>

            <div className="w-[180px]">
              <Select
                value={sort}
                onValueChange={(val) => updateParams({ sort: val })}
              >
                <SelectTrigger className="h-9 rounded-xl text-xs sm:text-sm">
                  <SelectValue placeholder="Sắp xếp" />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:w-64 lg:shrink-0">
          <div className="sticky top-28 rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-xs backdrop-blur-xs">
            <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <SlidersHorizontal
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              <h2 className="text-sm font-bold text-slate-900">Bộ lọc</h2>
            </div>
            {filterForm}
          </div>
        </aside>

        {/* Results */}
        <div className="min-w-0 flex-1">
          {activeFilterChips.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900 transition-colors hover:bg-teal-100"
                >
                  {chip.label}
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Xóa tất cả
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200/80 bg-white p-3"
                >
                  <Skeleton className="aspect-square w-full rounded-xl" />
                  <Skeleton className="mt-3 h-3 w-1/2" />
                  <Skeleton className="mt-2 h-4 w-full" />
                  <Skeleton className="mt-3 h-5 w-1/2" />
                  <Skeleton className="mt-3 h-8 w-full rounded-xl" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <PackageOpen className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                Không tìm thấy sản phẩm phù hợp
              </h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc để xem thêm đồ
                uống khác.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-5 rounded-xl"
                onClick={clearAllFilters}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Đặt lại bộ lọc
              </Button>
            </div>
          ) : (
            <StaggerGrid
              className={
                isFetching
                  ? "grid grid-cols-2 gap-3 opacity-70 transition-opacity sm:gap-4 md:grid-cols-3 xl:grid-cols-4"
                  : "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4"
              }
            >
              {products.map((product) => (
                <StaggerItem key={product.id}>
                  <ProductCard product={product} />
                </StaggerItem>
              ))}
            </StaggerGrid>
          )}

          {/* Pagination */}
          {!isLoading && totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => updateParams({ page: page - 1 })}
                className="rounded-lg"
                aria-label="Trang trước"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Trước</span>
              </Button>

              {buildPageNumbers(page, totalPages).map((entry, idx) =>
                entry === "..." ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-2 text-sm text-muted-foreground"
                  >
                    …
                  </span>
                ) : (
                  <Button
                    key={entry}
                    type="button"
                    variant={entry === page ? "default" : "outline"}
                    size="sm"
                    onClick={() => updateParams({ page: entry })}
                    className="h-8 min-w-[2rem] rounded-lg px-2.5 tabular-nums"
                  >
                    {entry}
                  </Button>
                )
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: page + 1 })}
                className="rounded-lg"
                aria-label="Trang sau"
              >
                <span className="hidden sm:inline">Sau</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile filter Sheet */}
      <Sheet open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
        <SheetContent
          side="right"
          className="w-[88vw] max-w-sm overflow-y-auto p-5"
        >
          <SheetHeader className="mb-4 text-left">
            <SheetTitle className="flex items-center gap-2 text-base font-bold">
              <SlidersHorizontal
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              Bộ lọc sản phẩm
            </SheetTitle>
            <SheetDescription className="text-xs">
              Lọc theo nhóm, loại, thương hiệu và khoảng giá.
            </SheetDescription>
          </SheetHeader>
          {filterForm}
        </SheetContent>
      </Sheet>
    </PageTransition>
  );
}

function CatalogFallback() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Skeleton className="h-8 w-56" />
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <Skeleton key={idx} className="h-72 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <React.Suspense fallback={<CatalogFallback />}>
      <CatalogContent />
    </React.Suspense>
  );
}
