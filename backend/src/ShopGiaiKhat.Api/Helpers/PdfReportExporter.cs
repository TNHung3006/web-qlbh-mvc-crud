using System.Globalization;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Reports;

namespace ShopGiaiKhat.Api.Helpers;

public static class PdfReportExporter
{
    private const string TealHex = "#0D9488";
    private const string SlateHex = "#0F172A";
    private const string MutedHex = "#475569";
    private const string LightBgHex = "#F8FAFC";
    private const string BorderHex = "#CBD5E1";

    static PdfReportExporter()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public static byte[] Generate(ExportReportData data)
    {
        ArgumentNullException.ThrowIfNull(data);

        var summary = data.Summary;
        var fromDate = NormalizeUtc(summary.FromUtc);
        var toDate = NormalizeUtc(summary.ToUtc);
        var generatedVn = DateTime.UtcNow.AddHours(7);

        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(24);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontSize(8.5f).FontColor(SlateHex));

                page.Header().Column(header =>
                {
                    header.Item().Row(row =>
                    {
                        row.RelativeItem().Column(brand =>
                        {
                            brand.Item().Text("SHOP GIẢI KHÁT")
                                .FontSize(15)
                                .Bold()
                                .FontColor(TealHex);
                            brand.Item().Text("Báo cáo doanh thu, giá vốn & lợi nhuận gộp")
                                .FontSize(9)
                                .FontColor(MutedHex);
                        });

                        row.ConstantItem(240).AlignRight().Column(meta =>
                        {
                            meta.Item().Text($"Kỳ báo cáo: {fromDate:dd/MM/yyyy} - {toDate:dd/MM/yyyy}")
                                .FontSize(8.5f)
                                .SemiBold();
                            meta.Item().Text($"Xuất lúc: {generatedVn:dd/MM/yyyy HH:mm}")
                                .FontSize(7.5f)
                                .FontColor(MutedHex);
                            meta.Item().Text("Chỉ tính đơn Hoàn thành theo ngày hoàn thành")
                                .FontSize(7.5f)
                                .Italic()
                                .FontColor(MutedHex);
                        });
                    });

                    header.Item().PaddingTop(6).LineHorizontal(1.25f).LineColor(TealHex);
                });

                page.Content().PaddingTop(10).Column(content =>
                {
                    // KPI Summary row
                    content.Item().Row(kpis =>
                    {
                        void AddKpiCard(string title, string value, string sub, string accentHex)
                        {
                            kpis.RelativeItem().PaddingRight(6).Border(0.75f).BorderColor(BorderHex)
                                .Background(LightBgHex).Padding(8).Column(c =>
                                {
                                    c.Item().Text(title).FontSize(7.5f).FontColor(MutedHex);
                                    c.Item().PaddingTop(2).Text(value).FontSize(12).Bold().FontColor(accentHex);
                                    c.Item().PaddingTop(1).Text(sub).FontSize(7).FontColor(MutedHex);
                                });
                        }

                        AddKpiCard(
                            "DOANH THU",
                            FormatVnd(summary.TotalRevenue),
                            $"TB/đơn: {FormatVnd(summary.AverageOrderValue)}",
                            TealHex);

                        AddKpiCard(
                            "TỔNG ĐƠN HÀNG",
                            summary.TotalOrders.ToString("#,##0", CultureInfo.InvariantCulture),
                            $"Online: {summary.OnlineOrders} | POS: {summary.PosOrders}",
                            SlateHex);

                        AddKpiCard(
                            "TỔNG GIÁ VỐN",
                            FormatVnd(summary.TotalCost ?? 0m),
                            "Theo giá vốn tại thời điểm bán",
                            SlateHex);

                        AddKpiCard(
                            "LỢI NHUẬN GỘP",
                            FormatVnd(summary.GrossProfit ?? 0m),
                            $"Biên LN: {(summary.ProfitMarginPercent ?? 0m).ToString("0.00", CultureInfo.InvariantCulture)}%",
                            TealHex);
                    });

                    // Time series table
                    content.Item().PaddingTop(12).Text("1. Doanh thu theo thời gian")
                        .FontSize(10).Bold().FontColor(SlateHex);

                    content.Item().PaddingTop(4).Table(table =>
                    {
                        table.ColumnsDefinition(cols =>
                        {
                            cols.RelativeColumn(1.4f);
                            cols.RelativeColumn(1f);
                            cols.RelativeColumn(1.5f);
                            cols.RelativeColumn(1.5f);
                            cols.RelativeColumn(1.5f);
                        });

                        table.Header(h =>
                        {
                            IContainer HeaderCell(IContainer c) =>
                                c.Background(TealHex).PaddingVertical(4).PaddingHorizontal(6);

                            h.Cell().Element(HeaderCell).Text("Kỳ").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignCenter().Text("Số đơn").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Doanh thu").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Giá vốn").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Lợi nhuận gộp").FontColor(Colors.White).Bold();
                        });

                        if (summary.TimeSeries.Count == 0)
                        {
                            table.Cell().ColumnSpan(5).Padding(8).AlignCenter()
                                .Text("Không có đơn hoàn thành trong kỳ báo cáo.").Italic().FontColor(MutedHex);
                        }
                        else
                        {
                            for (var i = 0; i < summary.TimeSeries.Count; i++)
                            {
                                var p = summary.TimeSeries[i];
                                var bg = i % 2 == 1 ? LightBgHex : "#FFFFFF";
                                IContainer Cell(IContainer c) =>
                                    c.Background(bg).BorderBottom(0.5f).BorderColor(BorderHex).PaddingVertical(3.5f).PaddingHorizontal(6);

                                table.Cell().Element(Cell).Text(p.Period);
                                table.Cell().Element(Cell).AlignCenter().Text(p.OrderCount.ToString("#,##0", CultureInfo.InvariantCulture));
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(p.Revenue));
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(p.Cost ?? 0m));
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(p.GrossProfit ?? 0m));
                            }
                        }
                    });

                    // Top Products table
                    content.Item().PaddingTop(12).Text("2. Top sản phẩm bán chạy")
                        .FontSize(10).Bold().FontColor(SlateHex);

                    content.Item().PaddingTop(4).Table(table =>
                    {
                        table.ColumnsDefinition(cols =>
                        {
                            cols.ConstantColumn(28);
                            cols.RelativeColumn(3f);
                            cols.RelativeColumn(0.9f);
                            cols.ConstantColumn(52);
                            cols.RelativeColumn(1.4f);
                            cols.RelativeColumn(1.4f);
                            cols.RelativeColumn(1.4f);
                        });

                        table.Header(h =>
                        {
                            IContainer HeaderCell(IContainer c) =>
                                c.Background(TealHex).PaddingVertical(4).PaddingHorizontal(5);

                            h.Cell().Element(HeaderCell).AlignCenter().Text("STT").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text("Sản phẩm").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignCenter().Text("ĐVT").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("SL bán").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Doanh thu").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Giá vốn").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Lợi nhuận").FontColor(Colors.White).Bold();
                        });

                        if (summary.TopProducts.Count == 0)
                        {
                            table.Cell().ColumnSpan(7).Padding(8).AlignCenter()
                                .Text("Chưa có dữ liệu sản phẩm.").Italic().FontColor(MutedHex);
                        }
                        else
                        {
                            for (var i = 0; i < summary.TopProducts.Count; i++)
                            {
                                var tp = summary.TopProducts[i];
                                var bg = i % 2 == 1 ? LightBgHex : "#FFFFFF";
                                IContainer Cell(IContainer c) =>
                                    c.Background(bg).BorderBottom(0.5f).BorderColor(BorderHex).PaddingVertical(3.5f).PaddingHorizontal(5);

                                table.Cell().Element(Cell).AlignCenter().Text((i + 1).ToString(CultureInfo.InvariantCulture));
                                table.Cell().Element(Cell).Text(tp.ProductName);
                                table.Cell().Element(Cell).AlignCenter().Text(tp.UnitName);
                                table.Cell().Element(Cell).AlignRight().Text(tp.QuantitySold.ToString("#,##0", CultureInfo.InvariantCulture));
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(tp.Revenue));
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(tp.Cost ?? 0m));
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(tp.GrossProfit ?? 0m));
                            }
                        }
                    });

                    // Orders summary table
                    content.Item().PaddingTop(12).Text($"3. Chi tiết đơn hàng hoàn thành ({data.Orders.Count} đơn)")
                        .FontSize(10).Bold().FontColor(SlateHex);

                    content.Item().PaddingTop(4).Table(table =>
                    {
                        table.ColumnsDefinition(cols =>
                        {
                            cols.RelativeColumn(1.5f);
                            cols.RelativeColumn(1.2f);
                            cols.RelativeColumn(0.8f);
                            cols.RelativeColumn(1.8f);
                            cols.RelativeColumn(1.2f);
                            cols.RelativeColumn(1.2f);
                            cols.RelativeColumn(1.2f);
                        });

                        table.Header(h =>
                        {
                            IContainer HeaderCell(IContainer c) =>
                                c.Background(TealHex).PaddingVertical(4).PaddingHorizontal(5);

                            h.Cell().Element(HeaderCell).Text("Mã đơn").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text("Hoàn thành").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignCenter().Text("Kênh").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).Text("Khách hàng").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Doanh thu").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Giá vốn").FontColor(Colors.White).Bold();
                            h.Cell().Element(HeaderCell).AlignRight().Text("Lợi nhuận").FontColor(Colors.White).Bold();
                        });

                        if (data.Orders.Count == 0)
                        {
                            table.Cell().ColumnSpan(7).Padding(8).AlignCenter()
                                .Text("Không có đơn hàng hoàn thành.").Italic().FontColor(MutedHex);
                        }
                        else
                        {
                            for (var i = 0; i < data.Orders.Count; i++)
                            {
                                var o = data.Orders[i];
                                var completedVn = NormalizeUtc(o.CompletedAt).AddHours(7);
                                var bg = i % 2 == 1 ? LightBgHex : "#FFFFFF";
                                IContainer Cell(IContainer c) =>
                                    c.Background(bg).BorderBottom(0.5f).BorderColor(BorderHex).PaddingVertical(3).PaddingHorizontal(5);

                                table.Cell().Element(Cell).Text(o.OrderCode);
                                table.Cell().Element(Cell).Text($"{completedVn:dd/MM/yyyy HH:mm}");
                                table.Cell().Element(Cell).AlignCenter().Text(o.Channel == SalesChannel.POS ? "POS" : "Online");
                                table.Cell().Element(Cell).Text(o.RecipientName);
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(o.TotalAmount));
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(o.TotalCost));
                                table.Cell().Element(Cell).AlignRight().Text(FormatVnd(o.GrossProfit));
                            }
                        }
                    });
                });

                page.Footer().Column(footer =>
                {
                    footer.Item().LineHorizontal(0.5f).LineColor(BorderHex);
                    footer.Item().PaddingTop(4).Row(row =>
                    {
                        row.RelativeItem().Text("Shop Giải Khát - Báo cáo quản trị nội bộ")
                            .FontSize(7.5f).FontColor(MutedHex);
                        row.ConstantItem(100).AlignRight().Text(text =>
                        {
                            text.Span("Trang ").FontSize(7.5f).FontColor(MutedHex);
                            text.CurrentPageNumber().FontSize(7.5f).FontColor(MutedHex);
                            text.Span(" / ").FontSize(7.5f).FontColor(MutedHex);
                            text.TotalPages().FontSize(7.5f).FontColor(MutedHex);
                        });
                    });
                });
            });
        });

        return document.GeneratePdf();
    }

    private static string FormatVnd(decimal amount) =>
        $"{decimal.Round(amount, 0, MidpointRounding.AwayFromZero).ToString("#,##0", CultureInfo.InvariantCulture)} đ";

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
}
