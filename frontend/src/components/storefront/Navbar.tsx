"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingCart,
  Tag,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, buildQueryString } from "@/lib/api-client";
import { calcDiscountPercent, formatVnd, getUserRoleLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import type { PagedResult, ProductDto, ProductGroupDto } from "@/types/api";

function BrandLogo() {
  return (
    <Link
      href="/"
      className="group flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 via-primary to-teal-700 text-white shadow-md shadow-teal-600/25 transition-transform duration-200 group-hover:-rotate-3 group-hover:scale-105">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
          <path d="M9.5 14.5a3 3 0 0 0 4 0" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-base font-bold tracking-tight text-slate-900">
          Shop <span className="text-primary">Giải Khát</span>
        </span>
        <span className="mt-0.5 text-[10px] font-medium text-muted-foreground">
          Tươi mát giao nhanh
        </span>
      </span>
    </Link>
  );
}

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const logout = useAuthStore((s) => s.logout);

  const items = useCartStore((s) => s.items);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const [mounted, setMounted] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [searchOpen, setSearchOpen] = React.useState(false);
  const searchContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setMounted(true);
    const onScroll = () => {
      setScrolled(window.scrollY > 16);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const { data: groups = [] } = useQuery({
    queryKey: ["catalog", "groups"],
    queryFn: () => apiClient.get<ProductGroupDto[]>("/api/v1/catalog/groups"),
    staleTime: 5 * 60_000,
  });

  const { data: suggestionResult, isFetching: isSearching } = useQuery({
    queryKey: ["products", "search-suggestions", debouncedSearch],
    queryFn: () =>
      apiClient.get<PagedResult<ProductDto>>(
        `/api/v1/products${buildQueryString({
          search: debouncedSearch,
          pageSize: 5,
        })}`
      ),
    enabled: debouncedSearch.length > 0,
    staleTime: 30_000,
  });

  const suggestions = suggestionResult?.items ?? [];
  const totalCartItems = mounted
    ? items.reduce((sum, item) => sum + item.quantity, 0)
    : 0;

  const isStaff = user != null && user.role !== "Customer";

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    if (trimmed) {
      router.push(`/products?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/products");
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success("Đã đăng xuất tài khoản");
    router.push("/");
  };

  return (
    <header
      className={cn(
        "glass-surface sticky top-0 z-40 border-b transition-all duration-200",
        scrolled
          ? "border-slate-200/90 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.18)]"
          : "border-slate-200/60"
      )}
    >
      <div
        className={cn(
          "mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 transition-all duration-200 sm:px-6 lg:px-8",
          scrolled ? "h-14" : "h-16"
        )}
      >
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Mở menu"
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </Button>
          <BrandLogo />
        </div>

        {/* Desktop live search */}
        <div
          ref={searchContainerRef}
          className="relative hidden max-w-xl flex-1 md:block"
        >
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchTerm}
              onFocus={() => {
                if (searchTerm.trim().length > 0) setSearchOpen(true);
              }}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setSearchOpen(e.target.value.trim().length > 0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setSearchOpen(false);
              }}
              placeholder="Tìm nước ngọt, trà, cà phê, tăng lực..."
              aria-label="Tìm kiếm sản phẩm"
              className="h-10 rounded-full border-slate-200/90 bg-slate-100/70 pl-10 pr-9 text-sm shadow-none transition-all focus-visible:bg-white focus-visible:shadow-sm"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Xóa từ khóa"
                onClick={() => {
                  setSearchTerm("");
                  setDebouncedSearch("");
                  setSearchOpen(false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </form>

          <AnimatePresence>
            {searchOpen && searchTerm.trim().length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-x-0 top-12 z-50 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/98 shadow-2xl shadow-slate-900/12 backdrop-blur-md"
              >
                {isSearching || searchTerm.trim() !== debouncedSearch ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-muted-foreground">
                    <Loader2
                      className="h-4 w-4 animate-spin text-primary"
                      aria-hidden="true"
                    />
                    Đang tìm sản phẩm...
                  </div>
                ) : suggestions.length === 0 ? (
                  <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                    Không tìm thấy đồ uống phù hợp với &ldquo;{debouncedSearch}
                    &rdquo;
                  </div>
                ) : (
                  <div>
                    <ul className="divide-y divide-slate-100">
                      {suggestions.map((product) => {
                        const discountPercent = calcDiscountPercent(
                          product.unitPrice,
                          product.salePrice
                        );
                        const hasRealDiscount =
                          discountPercent !== null && product.salePrice != null;
                        const displayPrice = hasRealDiscount
                          ? (product.salePrice as number)
                          : product.unitPrice;

                        return (
                          <li key={product.id}>
                            <Link
                              href={`/products/${product.slug}`}
                              onClick={() => setSearchOpen(false)}
                              className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-teal-50/60"
                            >
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 p-1">
                                {product.imageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={product.imageUrl}
                                    alt={product.name}
                                    className="h-full w-full object-contain"
                                  />
                                ) : (
                                  <Package
                                    className="h-5 w-5 text-slate-300"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-slate-900">
                                  {product.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {product.brandName} · {product.unitName}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-sm font-bold text-primary-hover tabular-nums">
                                  {formatVnd(displayPrice)}
                                </p>
                                {hasRealDiscount && (
                                  <p className="text-[11px] font-semibold text-accent">
                                    -{discountPercent}%
                                  </p>
                                )}
                              </div>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                    <Link
                      href={`/products?search=${encodeURIComponent(
                        debouncedSearch
                      )}`}
                      onClick={() => setSearchOpen(false)}
                      className="block border-t border-slate-100 bg-slate-50/90 px-4 py-2.5 text-center text-xs font-semibold text-primary transition-colors hover:bg-teal-50"
                    >
                      Xem tất cả kết quả cho &ldquo;{debouncedSearch}&rdquo;
                    </Link>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-2">
          {isStaff && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="hidden rounded-full border-teal-200/90 bg-teal-50/60 text-teal-800 hover:bg-teal-100/70 xl:inline-flex"
            >
              <Link href="/admin">
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                Quản trị
              </Link>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDrawerOpen(true)}
            aria-label="Mở giỏ hàng"
            className="relative h-10 rounded-full border-slate-200/90 bg-white/90 px-3.5 hover:border-teal-300 hover:bg-teal-50/50"
          >
            <ShoppingCart
              className="h-4 w-4 text-primary-hover"
              aria-hidden="true"
            />
            <span className="hidden text-sm font-semibold text-slate-800 sm:inline">
              Giỏ hàng
            </span>
            {totalCartItems > 0 && (
              <motion.span
                key={totalCartItems}
                initial={{ scale: 0.65 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
                className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gradient-to-r from-orange-500 to-accent px-1.5 text-[11px] font-bold text-white shadow-xs tabular-nums"
              >
                {totalCartItems > 99 ? "99+" : totalCartItems}
              </motion.span>
            )}
          </Button>

          {!isInitialized ? (
            <div className="skeleton-shimmer hidden h-10 w-24 rounded-full sm:block" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-10 gap-2 rounded-full pl-2 pr-3 hover:bg-slate-100/80"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-teal-500/20 to-emerald-500/20 text-xs font-bold text-teal-800 ring-1 ring-teal-500/20">
                    {user.fullName.charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden max-w-[120px] truncate text-sm font-semibold text-slate-800 sm:inline">
                    {user.fullName}
                  </span>
                  <ChevronDown
                    className="hidden h-4 w-4 text-slate-500 sm:inline"
                    aria-hidden="true"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {user.fullName}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="truncate text-xs text-muted-foreground">
                      {user.phone}
                    </span>
                    {isStaff && (
                      <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                        {getUserRoleLabel(user.role)}
                      </Badge>
                    )}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {isStaff && (
                  <DropdownMenuItem asChild>
                    <Link href="/admin" className="font-semibold text-primary-hover">
                      <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                      Trang quản trị &amp; POS
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                  <Link href="/profile">
                    <User className="h-4 w-4" aria-hidden="true" />
                    Hồ sơ cá nhân
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/orders">
                    <Package className="h-4 w-4" aria-hidden="true" />
                    Đơn hàng của tôi
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-rose-600 focus:bg-rose-50 focus:text-rose-700"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Đăng xuất
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden items-center gap-1.5 sm:flex">
              <Button asChild variant="ghost" size="sm" className="rounded-full">
                <Link href="/login">Đăng nhập</Link>
              </Button>
              <Button asChild size="sm" className="rounded-full">
                <Link href="/register">Đăng ký</Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Beverage group navigation strip (desktop) */}
      <nav
        aria-label="Danh mục đồ uống"
        className="hidden border-t border-slate-100/90 bg-white/60 lg:block"
      >
        <div className="mx-auto flex h-10 max-w-7xl items-center gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
          <Link
            href="/products"
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-all",
              pathname === "/products"
                ? "bg-teal-50 text-teal-800"
                : "text-slate-700 hover:bg-slate-100/80 hover:text-primary"
            )}
          >
            Tất cả sản phẩm
          </Link>
          <Link
            href="/products?onSaleOnly=true"
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-accent transition-all hover:bg-orange-50"
          >
            <Tag className="h-3 w-3" aria-hidden="true" />
            Đang giảm giá
          </Link>
          {groups.map((group) => (
            <Link
              key={group.id}
              href={`/products?groupId=${group.id}`}
              className="shrink-0 rounded-full px-3 py-1 text-xs font-medium text-slate-600 transition-all hover:bg-teal-50/70 hover:text-teal-800"
            >
              {group.name}
            </Link>
          ))}
        </div>
      </nav>

      {/* Mobile menu Sheet */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent
          side="left"
          className="flex w-[86vw] max-w-xs flex-col gap-5 overflow-y-auto p-5"
        >
          <SheetHeader className="text-left">
            <SheetTitle>
              <BrandLogo />
            </SheetTitle>
            <SheetDescription className="sr-only">
              Menu điều hướng Shop Giải Khát
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleSearchSubmit} className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm đồ uống..."
              className="rounded-xl pl-9"
            />
          </form>

          <div className="space-y-1">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Danh mục
            </p>
            <Link
              href="/products"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-xl px-2.5 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-teal-50 hover:text-primary"
            >
              Tất cả sản phẩm
            </Link>
            <Link
              href="/products?onSaleOnly=true"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-accent transition-colors hover:bg-orange-50"
            >
              <Tag className="h-4 w-4" aria-hidden="true" />
              Đang giảm giá
            </Link>
            {groups.map((group) => (
              <Link
                key={group.id}
                href={`/products?groupId=${group.id}`}
                onClick={() => setMobileMenuOpen(false)}
                className="block rounded-xl px-2.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
              >
                {group.name}
              </Link>
            ))}
          </div>

          <div className="mt-auto space-y-2 border-t border-border pt-4">
            {user ? (
              <>
                {isStaff && (
                  <Button asChild className="w-full justify-start rounded-xl">
                    <Link
                      href="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                      Trang quản trị &amp; POS
                    </Link>
                  </Button>
                )}
                <Button
                  asChild
                  variant="outline"
                  className="w-full justify-start rounded-xl"
                >
                  <Link href="/profile" onClick={() => setMobileMenuOpen(false)}>
                    <User className="h-4 w-4" aria-hidden="true" />
                    Hồ sơ cá nhân
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="w-full justify-start rounded-xl"
                >
                  <Link href="/orders" onClick={() => setMobileMenuOpen(false)}>
                    <Package className="h-4 w-4" aria-hidden="true" />
                    Đơn hàng của tôi
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full justify-start rounded-xl text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleLogout();
                  }}
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Đăng xuất
                </Button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button asChild variant="outline" className="rounded-xl">
                  <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                    Đăng nhập
                  </Link>
                </Button>
                <Button asChild className="rounded-xl">
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Đăng ký
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
