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
      <div className="flex h-72 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-sm text-muted-foreground">
        Chưa có dữ liệu đơn hoàn tất trong khoảng thời gian đã chọn.
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0D9488" stopOpacity={0.32} />
              <stop offset="95%" stopColor="#0D9488" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F97316" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#F97316" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="#E5ECF0"
          />
          <XAxis
            dataKey="period"
            tick={{ fontSize: 11, fill: "#64748B" }}
            tickLine={false}
            axisLine={{ stroke: "#E5ECF0" }}
            dy={6}
          />
          <YAxis
            tickFormatter={formatCompactVnd}
            tick={{ fontSize: 11, fill: "#64748B" }}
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
              borderRadius: "14px",
              border: "1px solid rgba(226,232,240,0.9)",
              backgroundColor: "rgba(255,255,255,0.96)",
              boxShadow: "0 14px 30px -10px rgb(15 23 42 / 0.14)",
              fontSize: "12.5px",
              padding: "10px 12px",
            }}
          />
          <Legend
            wrapperStyle={{ fontSize: "12.5px", paddingTop: "8px" }}
            iconType="circle"
          />
          <Area
            type="monotone"
            dataKey="revenue"
            name="Doanh thu"
            stroke="#0D9488"
            strokeWidth={2.5}
            activeDot={{ r: 5, strokeWidth: 2, stroke: "#ffffff" }}
            fill="url(#revenueFill)"
          />
          {showProfit && (
            <Area
              type="monotone"
              dataKey="grossProfit"
              name="Lợi nhuận gộp"
              stroke="#F97316"
              strokeWidth={2.2}
              activeDot={{ r: 5, strokeWidth: 2, stroke: "#ffffff" }}
              fill="url(#profitFill)"
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
