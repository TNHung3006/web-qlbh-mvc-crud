"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import { RevenueChart } from "@/components/admin/RevenueChart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DashboardReportDto } from "@/types/api";

function formatDateInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

export default function AdminReportsPage() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === "Admin";

  const defaultTo = React.useMemo(() => new Date(), []);
  const defaultFrom = React.useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return d;
  }, []);

  const [fromDate, setFromDate] = React.useState(formatDateInput(defaultFrom));
  const [toDate, setToDate] = React.useState(formatDateInput(defaultTo));
  const [groupBy, setGroupBy] = React.useState<"day" | "month">("day");
  const [exporting, setExporting] = React.useState<"excel" | "pdf" | null>(null);

  const fromIso = fromDate ? new Date(`${fromDate}T00:00:00`).toISOString() : undefined;
  const toIso = toDate ? new Date(`${toDate}T23:59:59`).toISOString() : undefined;

  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin", "reports", fromIso, toIso, groupBy],
    queryFn: () =>
      apiClient.get<DashboardReportDto>(
        `/api/v1/reports/dashboard${buildQueryString({
          from: fromIso,
          to: toIso,
          groupBy,
        })}`
      ),
    enabled: isAdmin,
  });

  if (!isAdmin) {
    return (
      <Card className="mx-auto max-w-md rounded-3xl p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          Chỉ Quản trị viên mới được xem báo cáo lợi nhuận & xuất file
        </h1>
      </Card>
    );
  }

  const handleExport = async (type: "excel" | "pdf") => {
    setExporting(type);
    try {
      const qs = buildQueryString({ from: fromIso, to: toIso });
      const endpoint =
        type === "excel"
          ? `/api/v1/reports/export/excel${qs}`
          : `/api/v1/reports/export/pdf${qs}`;
      const fallback =
        type === "excel"
          ? `BaoCaoDoanhThu-${fromDate}-${toDate}.xlsx`
          : `BaoCaoDoanhThu-${fromDate}-${toDate}.pdf`;

      const { blob, filename } = await apiClient.downloadBlob(
        endpoint,
        fallback
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(
        type === "excel"
          ? "Đã xuất báo cáo Excel (.xlsx)!"
          : "Đã xuất báo cáo PDF!"
      );
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể xuất báo cáo."
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Báo cáo doanh thu & Lợi nhuận
          </h1>
          <p className="text-sm text-muted-foreground">
            Tổng hợp doanh thu, giá vốn, lợi nhuận gộp từ đơn hoàn tất và xuất Excel/PDF.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={exporting !== null}
            onClick={() => handleExport("excel")}
          >
            {exporting === "excel" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            )}
            Xuất Excel (.xlsx)
          </Button>
          <Button
            type="button"
            className="rounded-xl"
            disabled={exporting !== null}
            onClick={() => handleExport("pdf")}
          >
            {exporting === "pdf" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            Xuất Báo Cáo PDF
          </Button>
        </div>
      </div>

      {/* Date Range Controls */}
      <Card className="rounded-2xl">
        <CardContent className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="fromDate">Từ ngày</Label>
            <Input
              id="fromDate"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="toDate">Đến ngày</Label>
            <Input
              id="toDate"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="groupBy">Gom nhóm biểu đồ</Label>
            <select
              id="groupBy"
              className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as "day" | "month")}
            >
              <option value="day">Theo ngày</option>
              <option value="month">Theo tháng</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : isError || !data ? (
        <Card className="rounded-2xl p-8 text-center text-sm text-rose-600">
          Không thể tải dữ liệu báo cáo.
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="rounded-2xl">
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Tổng doanh thu
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-primary-hover">
                  {formatVnd(data.totalRevenue)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.totalOrders} đơn hoàn tất ({data.onlineOrders} Online /{" "}
                  {data.posOrders} POS)
                </p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Tổng giá vốn (COGS)
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                  {formatVnd(data.totalCost ?? 0)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Theo giá vốn bình quân tại thời điểm bán
                </p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Lợi nhuận gộp
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
                  {formatVnd(data.grossProfit ?? 0)}
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  Biên lợi nhuận:{" "}
                  {data.profitMarginPercent != null
                    ? `${data.profitMarginPercent.toFixed(1)}%`
                    : "0%"}
                </p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Giá trị đơn trung bình
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                  {formatVnd(data.averageOrderValue)}
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <Download className="h-3 w-3" /> Sẵn sàng xuất Excel / PDF
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg">
                Biểu đồ Doanh thu & Lợi nhuận gộp
              </CardTitle>
              <CardDescription>
                Kỳ báo cáo từ {fromDate} đến {toDate}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RevenueChart data={data.timeSeries} showProfit={true} />
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg">
                Top sản phẩm bán chạy & đóng góp lợi nhuận
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {data.topProducts.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Không có sản phẩm bán ra trong kỳ đã chọn.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Sản phẩm</TableHead>
                        <TableHead className="text-right">SL bán</TableHead>
                        <TableHead className="text-right">Doanh thu</TableHead>
                        <TableHead className="text-right">Giá vốn</TableHead>
                        <TableHead className="text-right">Lợi nhuận gộp</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.topProducts.map((item, idx) => (
                        <TableRow key={item.productId}>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-semibold text-slate-900">
                            {item.productName}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {item.quantitySold} {item.unitName}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatVnd(item.revenue)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            {formatVnd(item.cost ?? 0)}
                          </TableCell>
                          <TableCell className="text-right font-bold tabular-nums text-emerald-700">
                            {formatVnd(item.grossProfit ?? 0)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
