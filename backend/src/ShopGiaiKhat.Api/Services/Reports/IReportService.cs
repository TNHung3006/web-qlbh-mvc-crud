using ShopGiaiKhat.Api.DTOs.Reports;

namespace ShopGiaiKhat.Api.Services.Reports;

public interface IReportService
{
    Task<DashboardReportDto> GetDashboardAsync(
        DateTime? from,
        DateTime? to,
        string? groupBy,
        bool includeCostAndProfit,
        CancellationToken ct = default);

    Task<ExportReportData> GetExportDataAsync(
        DateTime? from,
        DateTime? to,
        CancellationToken ct = default);
}
