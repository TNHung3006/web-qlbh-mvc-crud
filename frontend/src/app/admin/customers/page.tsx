"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Eye, Search } from "lucide-react";
import { apiClient, buildQueryString } from "@/lib/api-client";
import {
  formatDateTime,
  formatVnd,
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  CustomerListItemDto,
  PagedResult,
  SalesOrderDto,
} from "@/types/api";

export default function AdminCustomersPage() {
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedCustomer, setSelectedCustomer] =
    React.useState<CustomerListItemDto | null>(null);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "customers", debouncedSearch, page],
    queryFn: () =>
      apiClient.get<PagedResult<CustomerListItemDto>>(
        `/api/v1/admin/customers${buildQueryString({
          search: debouncedSearch || undefined,
          page,
          pageSize: 15,
        })}`
      ),
  });

  const { data: customerOrders, isLoading: loadingOrders } = useQuery({
    queryKey: ["admin", "customer-orders", selectedCustomer?.phone],
    queryFn: () =>
      apiClient.get<PagedResult<SalesOrderDto>>(
        `/api/v1/admin/orders${buildQueryString({
          search: selectedCustomer?.phone || selectedCustomer?.fullName,
          page: 1,
          pageSize: 20,
        })}`
      ),
    enabled: Boolean(selectedCustomer),
  });

  const customers = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Danh sách khách hàng
        </h1>
        <p className="text-sm text-muted-foreground">
          Tra cứu thông tin liên hệ, địa chỉ giao hàng và lịch sử đơn hàng của khách.
        </p>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, SĐT, email hoặc tài khoản..."
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : customers.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              Không tìm thấy khách hàng nào.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Khách hàng</TableHead>
                    <TableHead>Liên hệ</TableHead>
                    <TableHead>Địa chỉ</TableHead>
                    <TableHead>Ngày đăng ký</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <p className="font-semibold text-slate-900">
                          {c.fullName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          @{c.username}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium text-slate-800">{c.phone}</p>
                        {c.email && (
                          <p className="text-muted-foreground">{c.email}</p>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {[c.address, c.wardName, c.provinceName]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(c.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={c.isActive ? "success" : "secondary"}>
                          {c.isActive ? "Hoạt động" : "Tạm khóa"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-lg text-xs"
                          onClick={() => setSelectedCustomer(c)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Lịch sử đơn
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
            Trước
          </Button>
          <span className="text-xs font-medium">
            Trang {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Sau
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      <Dialog
        open={Boolean(selectedCustomer)}
        onOpenChange={(open) => {
          if (!open) setSelectedCustomer(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {selectedCustomer && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Lịch sử đơn hàng — {selectedCustomer.fullName}
                </DialogTitle>
                <DialogDescription>
                  SĐT: {selectedCustomer.phone} • @{selectedCustomer.username}
                </DialogDescription>
              </DialogHeader>

              {loadingOrders ? (
                <Skeleton className="h-32 w-full rounded-xl" />
              ) : (customerOrders?.items ?? []).length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Khách hàng này chưa có đơn hàng nào.
                </p>
              ) : (
                <div className="max-h-96 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mã đơn</TableHead>
                        <TableHead>Trạng thái</TableHead>
                        <TableHead className="text-right">Tổng tiền</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(customerOrders?.items ?? []).map((order) => (
                        <TableRow key={order.id}>
                          <TableCell>
                            <p className="font-mono text-xs font-bold">
                              {order.orderCode}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatDateTime(order.createdAt)} • {order.channel}
                            </p>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <Badge
                                variant={
                                  getOrderStatusBadge(order.orderStatus).variant
                                }
                              >
                                {getOrderStatusBadge(order.orderStatus).label}
                              </Badge>
                              <Badge
                                variant={
                                  getPaymentStatusBadge(order.paymentStatus)
                                    .variant
                                }
                              >
                                {
                                  getPaymentStatusBadge(order.paymentStatus)
                                    .label
                                }
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-bold tabular-nums">
                            {formatVnd(order.totalAmount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
