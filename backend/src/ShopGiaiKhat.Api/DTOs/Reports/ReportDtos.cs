using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.DTOs.Reports;

public sealed record DashboardReportDto(
    DateTime FromUtc,
    DateTime ToUtc,
    string GroupBy,
    decimal TotalRevenue,
    int TotalOrders,
    int OnlineOrders,
    int PosOrders,
    decimal AverageOrderValue,
    decimal? TotalCost,
    decimal? GrossProfit,
    decimal? ProfitMarginPercent,
    int LowStockCount,
    IReadOnlyList<ReportTimeSeriesPointDto> TimeSeries,
    IReadOnlyList<TopProductReportDto> TopProducts,
    IReadOnlyList<LowStockSummaryDto> LowStockProducts,
    IReadOnlyList<RecentOrderReportDto> RecentOrders);

public sealed record ReportTimeSeriesPointDto(
    string Period,
    decimal Revenue,
    int OrderCount,
    decimal? Cost,
    decimal? GrossProfit);

public sealed record TopProductReportDto(
    int ProductId,
    string ProductName,
    string UnitName,
    int QuantitySold,
    decimal Revenue,
    decimal? Cost,
    decimal? GrossProfit);

public sealed record LowStockSummaryDto(
    int ProductId,
    string Sku,
    string Name,
    string UnitName,
    int StockQuantity,
    int LowStockThreshold,
    ProductStatus Status);

public sealed record RecentOrderReportDto(
    int Id,
    string OrderCode,
    SalesChannel Channel,
    string RecipientName,
    decimal TotalAmount,
    PaymentMethod PaymentMethod,
    PaymentStatus PaymentStatus,
    OrderStatus OrderStatus,
    DateTime? CompletedAt,
    DateTime CreatedAt);

public sealed record ReportOrderDetailRow(
    string OrderCode,
    SalesChannel Channel,
    string RecipientName,
    DateTime CompletedAt,
    PaymentMethod PaymentMethod,
    decimal Subtotal,
    decimal DiscountAmount,
    decimal ShippingFee,
    decimal TotalAmount,
    decimal TotalCost,
    decimal GrossProfit);

public sealed record ExportReportData(
    DashboardReportDto Summary,
    IReadOnlyList<ReportOrderDetailRow> Orders);
