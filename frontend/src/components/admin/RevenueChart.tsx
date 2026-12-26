"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatVnd } from "@/lib/format";
import type { ReportTimeSeriesPointDto } from "@/types/api";

interface RevenueChartProps {
  data: ReportTimeSeriesPointDto[];
  showProfit: boolean;
}

function formatCompactVnd(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}tr`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(value);
}

export function RevenueChart({ data, showProfit }: RevenueChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-sm text-muted-foreground">
        Chưa có dữ liệu đơn hoàn tất trong khoảng thời gian đã chọn.
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0D9488" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#F97316" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#F97316" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis
            dataKey="period"
            tick={{ fontSize: 12, fill: "#64748B" }}
            tickLine={false}
            axisLine={{ stroke: "#E2E8F0" }}
          />
          <YAxis
            tickFormatter={formatCompactVnd}
            tick={{ fontSize: 12, fill: "#64748B" }}
            tickLine={false}
            axisLine={false}
            width={56}
          />
          <Tooltip
            formatter={(value, name) => [
              formatVnd(Number(value ?? 0)),
              String(name),
            ]}
            contentStyle={{
              borderRadius: "12px",
              borderColor: "#E2E8F0",
              boxShadow: "0 10px 25px -5px rgb(15 23 42 / 0.1)",
              fontSize: "13px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "13px" }} />
          <Area
            type="monotone"
            dataKey="revenue"
            name="Doanh thu"
            stroke="#0D9488"
            strokeWidth={2.5}
            fill="url(#revenueFill)"
          />
          {showProfit && (
            <Area
              type="monotone"
              dataKey="grossProfit"
              name="Lợi nhuận gộp"
              stroke="#F97316"
              strokeWidth={2.2}
              fill="url(#profitFill)"
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
