using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Reports;

namespace ShopGiaiKhat.Api.Services.Reports;

public sealed class ReportService : IReportService
{
    private readonly AppDbContext _db;

    public ReportService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<DashboardReportDto> GetDashboardAsync(
        DateTime? from,
        DateTime? to,
        string? groupBy,
        bool includeCostAndProfit,
        CancellationToken ct = default)
    {
        var (fromUtc, toUtc, normalizedGroupBy) = ResolveRangeAndGroupBy(from, to, groupBy);
        var orders = await LoadCompletedOrdersAsync(fromUtc, toUtc, ct);
        return await BuildDashboardAsync(fromUtc, toUtc, normalizedGroupBy, orders, includeCostAndProfit, ct);
    }

    public async Task<ExportReportData> GetExportDataAsync(
        DateTime? from,
        DateTime? to,
        CancellationToken ct = default)
    {
        var (fromUtc, toUtc, normalizedGroupBy) = ResolveRangeAndGroupBy(from, to, "day");
        var orders = await LoadCompletedOrdersAsync(fromUtc, toUtc, ct);
        var summary = await BuildDashboardAsync(fromUtc, toUtc, normalizedGroupBy, orders, includeCostAndProfit: true, ct);

        var orderRows = orders
            .OrderByDescending(o => o.EffectiveCompletedAt)
            .ThenByDescending(o => o.Id)
            .Select(o =>
            {
                var orderCost = o.Items.Sum(i => i.CostPriceSnapshot * i.Quantity);
                return new ReportOrderDetailRow(
                    o.OrderCode,
                    o.Channel,
                    o.RecipientName,
                    o.EffectiveCompletedAt,
                    o.PaymentMethod,
                    o.Subtotal,
                    o.DiscountAmount,
                    o.ShippingFee,
                    o.TotalAmount,
                    orderCost,
                    o.TotalAmount - orderCost);
            })
            .ToList();

        return new ExportReportData(summary, orderRows);
    }

    private async Task<List<CompletedOrderProjection>> LoadCompletedOrdersAsync(
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct)
    {
        return await _db.SalesOrders
            .AsNoTracking()
            .Where(o =>
                o.OrderStatus == OrderStatus.Completed &&
                (o.CompletedAt ?? o.CreatedAt) >= fromUtc &&
                (o.CompletedAt ?? o.CreatedAt) <= toUtc)
            .Select(o => new CompletedOrderProjection(
                o.Id,
                o.OrderCode,
                o.Channel,
                o.RecipientName,
                o.PaymentMethod,
                o.PaymentStatus,
                o.OrderStatus,
                o.Subtotal,
                o.DiscountAmount,
                o.ShippingFee,
                o.TotalAmount,
                o.CompletedAt,
                o.CreatedAt,
                o.Items.Select(i => new CompletedOrderItemProjection(
                    i.ProductId,
                    i.ProductNameSnapshot,
                    i.UnitNameSnapshot,
                    i.Quantity,
                    i.LineTotal,
                    i.CostPriceSnapshot)).ToList()))
            .ToListAsync(ct);
    }

    private async Task<DashboardReportDto> BuildDashboardAsync(
        DateTime fromUtc,
        DateTime toUtc,
        string groupBy,
        List<CompletedOrderProjection> orders,
        bool includeCostAndProfit,
        CancellationToken ct)
    {
        var totalRevenue = orders.Sum(o => o.TotalAmount);
        var totalOrders = orders.Count;
        var onlineOrders = orders.Count(o => o.Channel == SalesChannel.Online);
        var posOrders = orders.Count(o => o.Channel == SalesChannel.POS);
        var averageOrderValue = totalOrders > 0
            ? Math.Round(totalRevenue / totalOrders, 0, MidpointRounding.AwayFromZero)
            : 0m;

        decimal? totalCost = null;
        decimal? grossProfit = null;
        decimal? profitMarginPercent = null;

        if (includeCostAndProfit)
        {
            var computedCost = orders.Sum(o => o.Items.Sum(i => i.CostPriceSnapshot * i.Quantity));
            var computedProfit = totalRevenue - computedCost;
            totalCost = computedCost;
            grossProfit = computedProfit;
            profitMarginPercent = totalRevenue > 0
                ? Math.Round((computedProfit / totalRevenue) * 100m, 2, MidpointRounding.AwayFromZero)
                : 0m;
        }

        var timeSeries = orders
            .GroupBy(o =>
            {
                var vnTime = NormalizeUtc(o.EffectiveCompletedAt).AddHours(7);
                return groupBy == "month"
                    ? vnTime.ToString("yyyy-MM")
                    : vnTime.ToString("yyyy-MM-dd");
            })
            .OrderBy(g => g.Key, StringComparer.Ordinal)
            .Select(g =>
            {
                var revenue = g.Sum(o => o.TotalAmount);
                decimal? cost = null;
                decimal? profit = null;
                if (includeCostAndProfit)
                {
                    var c = g.Sum(o => o.Items.Sum(i => i.CostPriceSnapshot * i.Quantity));
                    cost = c;
                    profit = revenue - c;
                }

                return new ReportTimeSeriesPointDto(g.Key, revenue, g.Count(), cost, profit);
            })
            .ToList();

        var topProducts = orders
            .SelectMany(o => o.Items)
            .GroupBy(i => i.ProductId)
            .Select(g =>
            {
                var first = g.First();
                var qtySold = g.Sum(i => i.Quantity);
                var revenue = g.Sum(i => i.LineTotal);
                decimal? cost = null;
                decimal? profit = null;
                if (includeCostAndProfit)
                {
                    var c = g.Sum(i => i.CostPriceSnapshot * i.Quantity);
                    cost = c;
                    profit = revenue - c;
                }

                return new TopProductReportDto(
                    g.Key,
                    first.ProductNameSnapshot,
                    first.UnitNameSnapshot,
                    qtySold,
                    revenue,
                    cost,
                    profit);
            })
            .OrderByDescending(x => x.QuantitySold)
            .ThenByDescending(x => x.Revenue)
            .Take(10)
            .ToList();

        var lowStockQuery = _db.Products
            .AsNoTracking()
            .Where(p =>
                (p.Status == ProductStatus.Active || p.Status == ProductStatus.OutOfStock) &&
                p.StockQuantity <= p.LowStockThreshold);

        var lowStockCount = await lowStockQuery.CountAsync(ct);
        var lowStockProducts = await lowStockQuery
            .Include(p => p.Unit)
            .OrderBy(p => p.StockQuantity)
            .ThenBy(p => p.Name)
            .Take(10)
            .Select(p => new LowStockSummaryDto(
                p.Id,
                p.Sku,
                p.Name,
                p.Unit.Name,
                p.StockQuantity,
                p.LowStockThreshold,
                p.Status))
            .ToListAsync(ct);

        var recentOrders = orders
            .OrderByDescending(o => o.EffectiveCompletedAt)
            .ThenByDescending(o => o.Id)
            .Take(5)
            .Select(o => new RecentOrderReportDto(
                o.Id,
                o.OrderCode,
                o.Channel,
                o.RecipientName,
                o.TotalAmount,
                o.PaymentMethod,
                o.PaymentStatus,
                o.OrderStatus,
                o.CompletedAt,
                o.CreatedAt))
            .ToList();

        return new DashboardReportDto(
            fromUtc,
            toUtc,
            groupBy,
            totalRevenue,
            totalOrders,
            onlineOrders,
            posOrders,
            averageOrderValue,
            totalCost,
            grossProfit,
            profitMarginPercent,
            lowStockCount,
            timeSeries,
            topProducts,
            lowStockProducts,
            recentOrders);
    }

    private static (DateTime FromUtc, DateTime ToUtc, string GroupBy) ResolveRangeAndGroupBy(
        DateTime? from,
        DateTime? to,
        string? groupBy)
    {
        var normalizedGroupBy = string.IsNullOrWhiteSpace(groupBy)
            ? "day"
            : groupBy.Trim().ToLowerInvariant();

        if (normalizedGroupBy is not ("day" or "month"))
        {
            throw new BusinessRuleException("Tham số groupBy chỉ chấp nhận 'day' hoặc 'month'.");
        }

        var toUtc = to.HasValue ? NormalizeUtcEnd(to.Value) : DateTime.UtcNow;
        var fromUtc = from.HasValue
            ? NormalizeUtc(from.Value)
            : (normalizedGroupBy == "month" ? toUtc.AddMonths(-12) : toUtc.AddDays(-30));

        if (fromUtc > toUtc)
        {
            throw new BusinessRuleException("Ngày bắt đầu không được lớn hơn ngày kết thúc.");
        }

        return (fromUtc, toUtc, normalizedGroupBy);
    }

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };

    private static DateTime NormalizeUtcEnd(DateTime value)
    {
        var normalized = NormalizeUtc(value);
        return normalized.TimeOfDay == TimeSpan.Zero
            ? normalized.Date.AddDays(1).AddTicks(-1)
            : normalized;
    }

    private sealed record CompletedOrderProjection(
        int Id,
        string OrderCode,
        SalesChannel Channel,
        string RecipientName,
        PaymentMethod PaymentMethod,
        PaymentStatus PaymentStatus,
        OrderStatus OrderStatus,
        decimal Subtotal,
        decimal DiscountAmount,
        decimal ShippingFee,
        decimal TotalAmount,
        DateTime? CompletedAt,
        DateTime CreatedAt,
        List<CompletedOrderItemProjection> Items)
    {
        public DateTime EffectiveCompletedAt => CompletedAt ?? CreatedAt;
    }

    private sealed record CompletedOrderItemProjection(
        int ProductId,
        string ProductNameSnapshot,
        string UnitNameSnapshot,
        int Quantity,
        decimal LineTotal,
        decimal CostPriceSnapshot);
}
