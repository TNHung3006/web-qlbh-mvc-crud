using ClosedXML.Excel;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Reports;

namespace ShopGiaiKhat.Api.Helpers;

public static class ExcelReportExporter
{
    private static readonly XLColor TealColor = XLColor.FromHtml("#0D9488");
    private static readonly XLColor LightRowColor = XLColor.FromHtml("#F8FAFC");
    private static readonly XLColor BorderColor = XLColor.FromHtml("#CBD5E1");
    private static readonly XLColor SlateColor = XLColor.FromHtml("#0F172A");

    public static byte[] Generate(ExportReportData data)
    {
        ArgumentNullException.ThrowIfNull(data);

        using var workbook = new XLWorkbook();

        BuildSummarySheet(workbook, data.Summary);
        BuildOrderDetailSheet(workbook, data.Orders);
        BuildTopProductsSheet(workbook, data.Summary.TopProducts);

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return stream.ToArray();
    }

    private static void BuildSummarySheet(XLWorkbook workbook, DashboardReportDto summary)
    {
        var ws = workbook.Worksheets.Add("Tổng quan");
        var fromDate = NormalizeUtc(summary.FromUtc);
        var toDate = NormalizeUtc(summary.ToUtc);

        ws.Cell(1, 1).Value = "BÁO CÁO DOANH THU & LỢI NHUẬN - SHOP GIẢI KHÁT";
        ws.Range(1, 1, 1, 5).Merge();
        ws.Cell(1, 1).Style.Font.Bold = true;
        ws.Cell(1, 1).Style.Font.FontSize = 14;
        ws.Cell(1, 1).Style.Font.FontColor = TealColor;

        ws.Cell(2, 1).Value = $"Kỳ báo cáo: {fromDate:dd/MM/yyyy} - {toDate:dd/MM/yyyy} (chỉ tính đơn Hoàn thành theo ngày hoàn thành)";
        ws.Range(2, 1, 2, 5).Merge();
        ws.Cell(2, 1).Style.Font.Italic = true;
        ws.Cell(2, 1).Style.Font.FontColor = XLColor.FromHtml("#475569");

        // KPI section
        var kpiHeaderRow = 4;
        ws.Cell(kpiHeaderRow, 1).Value = "Chỉ số KPI";
        ws.Cell(kpiHeaderRow, 2).Value = "Giá trị";
        StyleHeaderRow(ws.Range(kpiHeaderRow, 1, kpiHeaderRow, 2));

        var kpis = new (string Label, object Value, string? Format)[]
        {
            ("Tổng doanh thu (VND)", summary.TotalRevenue, "#,##0"),
            ("Tổng số đơn hoàn thành", summary.TotalOrders, "#,##0"),
            ("Số đơn Online", summary.OnlineOrders, "#,##0"),
            ("Số đơn POS tại quầy", summary.PosOrders, "#,##0"),
            ("Giá trị đơn trung bình (VND)", summary.AverageOrderValue, "#,##0"),
            ("Tổng giá vốn (VND)", summary.TotalCost ?? 0m, "#,##0"),
            ("Lợi nhuận gộp (VND)", summary.GrossProfit ?? 0m, "#,##0"),
            ("Biên lợi nhuận gộp (%)", (summary.ProfitMarginPercent ?? 0m) / 100m, "0.00%"),
            ("Sản phẩm sắp hết hàng", summary.LowStockCount, "#,##0")
        };

        var r = kpiHeaderRow + 1;
        for (var i = 0; i < kpis.Length; i++)
        {
            var (label, value, format) = kpis[i];
            ws.Cell(r, 1).Value = label;
            var valCell = ws.Cell(r, 2);
            switch (value)
            {
                case decimal dec:
                    valCell.Value = dec;
                    break;
                case int num:
                    valCell.Value = num;
                    break;
            }
            if (format is not null)
            {
                valCell.Style.NumberFormat.Format = format;
            }
            valCell.Style.Font.Bold = true;

            if (i % 2 == 1)
            {
                ws.Range(r, 1, r, 2).Style.Fill.BackgroundColor = LightRowColor;
            }
            StyleDataBorder(ws.Range(r, 1, r, 2));
            r++;
        }

        // Time series section
        var tsStartRow = r + 2;
        ws.Cell(tsStartRow - 1, 1).Value = "Biến động doanh thu theo thời gian";
        ws.Cell(tsStartRow - 1, 1).Style.Font.Bold = true;
        ws.Cell(tsStartRow - 1, 1).Style.Font.FontColor = SlateColor;

        var tsHeaders = new[] { "Kỳ", "Số đơn", "Doanh thu (VND)", "Giá vốn (VND)", "Lợi nhuận gộp (VND)" };
        for (var c = 0; c < tsHeaders.Length; c++)
        {
            ws.Cell(tsStartRow, c + 1).Value = tsHeaders[c];
        }
        StyleHeaderRow(ws.Range(tsStartRow, 1, tsStartRow, tsHeaders.Length));

        var tr = tsStartRow + 1;
        for (var i = 0; i < summary.TimeSeries.Count; i++)
        {
            var p = summary.TimeSeries[i];
            ws.Cell(tr, 1).Value = p.Period;
            ws.Cell(tr, 2).Value = p.OrderCount;
            ws.Cell(tr, 2).Style.NumberFormat.Format = "#,##0";
            ws.Cell(tr, 3).Value = p.Revenue;
            ws.Cell(tr, 3).Style.NumberFormat.Format = "#,##0";
            ws.Cell(tr, 4).Value = p.Cost ?? 0m;
            ws.Cell(tr, 4).Style.NumberFormat.Format = "#,##0";
            ws.Cell(tr, 5).Value = p.GrossProfit ?? 0m;
            ws.Cell(tr, 5).Style.NumberFormat.Format = "#,##0";

            if (i % 2 == 1)
            {
                ws.Range(tr, 1, tr, 5).Style.Fill.BackgroundColor = LightRowColor;
            }
            StyleDataBorder(ws.Range(tr, 1, tr, 5));
            tr++;
        }

        ws.Columns().AdjustToContents();
    }

    private static void BuildOrderDetailSheet(XLWorkbook workbook, IReadOnlyList<ReportOrderDetailRow> orders)
    {
        var ws = workbook.Worksheets.Add("Chi tiết đơn hàng");
        var headers = new[]
        {
            "Mã đơn",
            "Kênh bán",
            "Khách hàng",
            "Ngày hoàn thành",
            "Phương thức TT",
            "Tạm tính",
            "Giảm giá",
            "Phí giao hàng",
            "Doanh thu",
            "Giá vốn",
            "Lợi nhuận gộp"
        };

        for (var c = 0; c < headers.Length; c++)
        {
            ws.Cell(1, c + 1).Value = headers[c];
        }
        StyleHeaderRow(ws.Range(1, 1, 1, headers.Length));

        var r = 2;
        for (var i = 0; i < orders.Count; i++)
        {
            var o = orders[i];
            var completedVn = NormalizeUtc(o.CompletedAt).AddHours(7);

            ws.Cell(r, 1).Value = o.OrderCode;
            ws.Cell(r, 2).Value = o.Channel == SalesChannel.POS ? "POS" : "Online";
            ws.Cell(r, 3).Value = o.RecipientName;
            ws.Cell(r, 4).Value = completedVn;
            ws.Cell(r, 4).Style.DateFormat.Format = "dd/MM/yyyy HH:mm";
            ws.Cell(r, 5).Value = FormatPaymentMethod(o.PaymentMethod);
            ws.Cell(r, 6).Value = o.Subtotal;
            ws.Cell(r, 7).Value = o.DiscountAmount;
            ws.Cell(r, 8).Value = o.ShippingFee;
            ws.Cell(r, 9).Value = o.TotalAmount;
            ws.Cell(r, 10).Value = o.TotalCost;
            ws.Cell(r, 11).Value = o.GrossProfit;

            for (var c = 6; c <= 11; c++)
            {
                ws.Cell(r, c).Style.NumberFormat.Format = "#,##0";
            }

            if (i % 2 == 1)
            {
                ws.Range(r, 1, r, headers.Length).Style.Fill.BackgroundColor = LightRowColor;
            }
            StyleDataBorder(ws.Range(r, 1, r, headers.Length));
            r++;
        }

        ws.SheetView.FreezeRows(1);
        ws.Columns().AdjustToContents();
    }

    private static void BuildTopProductsSheet(XLWorkbook workbook, IReadOnlyList<TopProductReportDto> topProducts)
    {
        var ws = workbook.Worksheets.Add("Top sản phẩm");
        var headers = new[]
        {
            "Hạng",
            "Mã SP",
            "Tên sản phẩm",
            "ĐVT",
            "Số lượng bán",
            "Doanh thu (VND)",
            "Giá vốn (VND)",
            "Lợi nhuận gộp (VND)"
        };

        for (var c = 0; c < headers.Length; c++)
        {
            ws.Cell(1, c + 1).Value = headers[c];
        }
        StyleHeaderRow(ws.Range(1, 1, 1, headers.Length));

        var r = 2;
        for (var i = 0; i < topProducts.Count; i++)
        {
            var p = topProducts[i];
            ws.Cell(r, 1).Value = i + 1;
            ws.Cell(r, 2).Value = p.ProductId;
            ws.Cell(r, 3).Value = p.ProductName;
            ws.Cell(r, 4).Value = p.UnitName;
            ws.Cell(r, 5).Value = p.QuantitySold;
            ws.Cell(r, 5).Style.NumberFormat.Format = "#,##0";
            ws.Cell(r, 6).Value = p.Revenue;
            ws.Cell(r, 6).Style.NumberFormat.Format = "#,##0";
            ws.Cell(r, 7).Value = p.Cost ?? 0m;
            ws.Cell(r, 7).Style.NumberFormat.Format = "#,##0";
            ws.Cell(r, 8).Value = p.GrossProfit ?? 0m;
            ws.Cell(r, 8).Style.NumberFormat.Format = "#,##0";

            if (i % 2 == 1)
            {
                ws.Range(r, 1, r, headers.Length).Style.Fill.BackgroundColor = LightRowColor;
            }
            StyleDataBorder(ws.Range(r, 1, r, headers.Length));
            r++;
        }

        ws.SheetView.FreezeRows(1);
        ws.Columns().AdjustToContents();
    }

    private static void StyleHeaderRow(IXLRange range)
    {
        range.Style.Fill.BackgroundColor = TealColor;
        range.Style.Font.FontColor = XLColor.White;
        range.Style.Font.Bold = true;
        range.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        range.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        StyleDataBorder(range);
    }

    private static void StyleDataBorder(IXLRange range)
    {
        range.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        range.Style.Border.InsideBorder = XLBorderStyleValues.Thin;
        range.Style.Border.OutsideBorderColor = BorderColor;
        range.Style.Border.InsideBorderColor = BorderColor;
    }

    private static string FormatPaymentMethod(PaymentMethod method) => method switch
    {
        PaymentMethod.COD => "COD",
        PaymentMethod.VietQR => "VietQR",
        PaymentMethod.VNPay => "VNPay",
        PaymentMethod.Cash => "Tiền mặt",
        _ => method.ToString()
    };

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
}
