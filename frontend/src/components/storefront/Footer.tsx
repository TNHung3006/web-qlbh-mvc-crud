"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Clock, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { ProductGroupDto } from "@/types/api";

export function Footer() {
  const { data: groups = [] } = useQuery({
    queryKey: ["catalog", "groups"],
    queryFn: () => apiClient.get<ProductGroupDto[]>("/api/v1/catalog/groups"),
    staleTime: 5 * 60_000,
  });

  return (
    <footer className="mt-auto border-t border-slate-200/80 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="space-y-3.5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 via-primary to-teal-700 text-white shadow-sm shadow-teal-600/20">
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
              <span className="text-lg font-bold tracking-tight text-slate-900">
                Shop <span className="text-primary">Giải Khát</span>
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Cửa hàng chuyên cung cấp nước giải khát chính hãng, bảo quản lạnh
              tươi mát và giao hàng nhanh tận nơi mỗi ngày.
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {["COD", "VietQR", "VNPay"].map((method) => (
                <span
                  key={method}
                  className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                >
                  {method}
                </span>
              ))}
            </div>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Danh mục đồ uống
            </h3>
            <ul className="mt-3.5 space-y-2 text-sm text-muted-foreground">
              <li>
                <Link
                  href="/products"
                  className="transition-colors hover:text-primary"
                >
                  Tất cả sản phẩm
                </Link>
              </li>
              <li>
                <Link
                  href="/products?onSaleOnly=true"
                  className="transition-colors hover:text-accent"
                >
                  Ưu đãi đang giảm giá
                </Link>
              </li>
              <li>
                <Link
                  href="/products?sort=best_selling"
                  className="transition-colors hover:text-primary"
                >
                  Sản phẩm bán chạy
                </Link>
              </li>
              {groups.slice(0, 4).map((group) => (
                <li key={group.id}>
                  <Link
                    href={`/products?groupId=${group.id}`}
                    className="transition-colors hover:text-primary"
                  >
                    {group.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Policies */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Hỗ trợ khách hàng
            </h3>
            <ul className="mt-3.5 space-y-2 text-sm text-muted-foreground">
              <li>Miễn phí giao hàng cho đơn từ 200.000 đ</li>
              <li>Phí giao hàng tiêu chuẩn: 20.000 đ</li>
              <li>Thanh toán COD, VietQR &amp; VNPay an toàn</li>
              <li>Kiểm tra hàng trước khi thanh toán</li>
              <li>
                <Link
                  href="/orders"
                  className="font-medium text-primary transition-colors hover:text-primary-hover"
                >
                  Tra cứu đơn hàng của tôi →
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Liên hệ
            </h3>
            <ul className="mt-3.5 space-y-2.5 text-sm text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>123 Đường Nguyễn Huệ, TP. Hồ Chí Minh</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>1900 6868</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>cskh@shopgiaikhat.vn</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>07:00 – 22:00 (Thứ 2 – Chủ nhật)</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-6 text-xs text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} Shop Giải Khát. Bảo lưu mọi quyền.</p>
          <p className="inline-flex items-center gap-1.5 text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Đồ uống chính hãng · Giao lạnh mỗi ngày
          </p>
        </div>
      </div>
    </footer>
  );
}
