using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.DTOs.Reports;
using ShopGiaiKhat.Api.Helpers;
using ShopGiaiKhat.Api.Services.Reports;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/reports")]
public sealed class ReportsController : ControllerBase
{
    private const string ExcelContentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private readonly IReportService _reportService;

    public ReportsController(IReportService reportService)
    {
        _reportService = reportService;
    }

    [HttpGet("dashboard")]
    [Authorize(Roles = "Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<DashboardReportDto>>> GetDashboard(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] string? groupBy = "day",
        CancellationToken cancellationToken = default)
    {
        var includeCostAndProfit = User.IsInRole("Admin");
        var report = await _reportService.GetDashboardAsync(from, to, groupBy, includeCostAndProfit, cancellationToken);
        return Ok(ApiResponse<DashboardReportDto>.Ok(report));
    }

    [HttpGet("export/excel")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ExportExcel(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        CancellationToken cancellationToken = default)
    {
        var data = await _reportService.GetExportDataAsync(from, to, cancellationToken);
        var bytes = ExcelReportExporter.Generate(data);
        var fileName = $"BaoCaoDoanhThu-{data.Summary.FromUtc:yyyyMMdd}-{data.Summary.ToUtc:yyyyMMdd}.xlsx";
        return File(bytes, ExcelContentType, fileName);
    }

    [HttpGet("export/pdf")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ExportPdf(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        CancellationToken cancellationToken = default)
    {
        var data = await _reportService.GetExportDataAsync(from, to, cancellationToken);
        var bytes = PdfReportExporter.Generate(data);
        var fileName = $"BaoCaoDoanhThu-{data.Summary.FromUtc:yyyyMMdd}-{data.Summary.ToUtc:yyyyMMdd}.pdf";
        return File(bytes, "application/pdf", fileName);
    }
}
