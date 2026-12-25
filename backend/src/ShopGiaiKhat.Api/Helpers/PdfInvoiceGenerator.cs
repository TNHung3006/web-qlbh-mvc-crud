using System.Globalization;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Helpers;

public static class PdfInvoiceGenerator
{
    private const string TealHex = "#0D9488";
    private const string SlateHex = "#0F172A";
    private const string MutedHex = "#475569";
    private const string BorderHex = "#CBD5E1";

    static PdfInvoiceGenerator()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public static byte[] Generate(SalesOrder order)
    {
        ArgumentNullException.ThrowIfNull(order);

        var createdVn = NormalizeUtc(order.CreatedAt).AddHours(7);
        var items = order.Items.OrderBy(i => i.Id).ToList();

        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A5);
                page.Margin(20);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontSize(8.5f).FontColor(SlateHex));

                page.Header().Column(header =>
                {
                    header.Item().Row(row =>
                    {
                        row.RelativeItem().Column(brand =>
                        {
                            brand.Item().Text("SHOP GIẢI KHÁT")
                                .FontSize(14)
                                .Bold()
                                .FontColor(TealHex);
                            brand.Item().Text("Cửa hàng nước giải khát & bán lẻ chính hãng")
                                .FontSize(7.5f)
                                .FontColor(MutedHex);
                        });

                        row.ConstantItem(145).AlignRight().Column(meta =>
                        {
                            meta.Item().Text("HÓA ĐƠN BÁN HÀNG")
                                .FontSize(10)
                                .Bold()
                                .FontColor(SlateHex);
                            meta.Item().Text($"Mã đơn: {order.OrderCode}")
                                .FontSize(8)
                                .SemiBold();
                            meta.Item().Text($"Ngày: {createdVn:dd/MM/yyyy HH:mm}")
                                .FontSize(7.5f)
                                .FontColor(MutedHex);
                        });
                    });

                    header.Item().PaddingTop(6).LineHorizontal(1).LineColor(TealHex);
                });

                page.Content().PaddingTop(8).Column(content =>
                {
                    // Customer & Order metadata
                    content.Item().Row(info =>
                    {
                        info.RelativeItem().Column(left =>
                        {
                            left.Item().Text($"Khách hàng: {order.RecipientName}").SemiBold();
                            left.Item().Text($"Số điện thoại: {order.RecipientPhone}");
                            if (!string.IsNullOrWhiteSpace(order.ShippingAddress))
                            {
                                var wardProvince = string.Join(", ",
                                    new[] { order.Ward?.Name, order.Ward?.Province?.Name }
                                        .Where(s => !string.IsNullOrWhiteSpace(s)));
                                var fullAddress = string.IsNullOrWhiteSpace(wardProvince)
                                    ? order.ShippingAddress
                                    : $"{order.ShippingAddress}, {wardProvince}";
                                left.Item().Text($"Địa chỉ: {fullAddress}");
                            }
                        });

                        info.ConstantItem(145).Column(right =>
                        {
                            var channelText = order.Channel == SalesChannel.POS ? "Tại quầy (POS)" : "Trực tuyến (Online)";
                            right.Item().Text($"Kênh bán: {channelText}");
                            right.Item().Text($"Thanh toán: {FormatPaymentMethod(order.PaymentMethod)}");
                            right.Item().Text($"Trạng thái TT: {FormatPaymentStatus(order.PaymentStatus)}");
                            if (order.Staff is not null)
                            {
                                right.Item().Text($"Nhân viên: {order.Staff.FullName}");
                            }
                        });
                    });

                    if (!string.IsNullOrWhiteSpace(order.Note))
                    {
                        content.Item().PaddingTop(4).Text($"Ghi chú: {order.Note}")
                            .FontSize(8)
                            .Italic()
                            .FontColor(MutedHex);
                    }

                    // Line items table
                    content.Item().PaddingTop(8).Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.ConstantColumn(22);  // STT
                            columns.RelativeColumn(3.2f); // Product
                            columns.RelativeColumn(1f);   // Unit
                            columns.ConstantColumn(28);   // Qty
                            columns.RelativeColumn(1.4f); // Unit price
                            columns.RelativeColumn(1.5f); // Total
                        });

                        table.Header(header =>
                        {
                            IContainer HeaderCell(IContainer c) =>
                                c.Background(TealHex)
                                    .PaddingVertical(4)
                                    .PaddingHorizontal(4);

                            header.Cell().Element(HeaderCell).AlignCenter().Text("STT").FontColor(Colors.White).Bold();
                            header.Cell().Element(HeaderCell).Text("Sản phẩm").FontColor(Colors.White).Bold();
                            header.Cell().Element(HeaderCell).AlignCenter().Text("ĐVT").FontColor(Colors.White).Bold();
                            header.Cell().Element(HeaderCell).AlignCenter().Text("SL").FontColor(Colors.White).Bold();
                            header.Cell().Element(HeaderCell).AlignRight().Text("Đơn giá").FontColor(Colors.White).Bold();
                            header.Cell().Element(HeaderCell).AlignRight().Text("Thành tiền").FontColor(Colors.White).Bold();
                        });

                        for (var idx = 0; idx < items.Count; idx++)
                        {
                            var item = items[idx];
                            var bg = idx % 2 == 1 ? "#F8FAFC" : "#FFFFFF";

                            IContainer DataCell(IContainer c) =>
                                c.Background(bg)
                                    .BorderBottom(0.5f)
                                    .BorderColor(BorderHex)
                                    .PaddingVertical(3.5f)
                                    .PaddingHorizontal(4);

                            table.Cell().Element(DataCell).AlignCenter().Text((idx + 1).ToString(CultureInfo.InvariantCulture));
                            table.Cell().Element(DataCell).Text(item.ProductNameSnapshot);
                            table.Cell().Element(DataCell).AlignCenter().Text(item.UnitNameSnapshot);
                            table.Cell().Element(DataCell).AlignCenter().Text(item.Quantity.ToString(CultureInfo.InvariantCulture));
                            table.Cell().Element(DataCell).AlignRight().Text(FormatVnd(item.UnitPriceSnapshot));
                            table.Cell().Element(DataCell).AlignRight().Text(FormatVnd(item.LineTotal));
                        }
                    });

                    // Totals summary
                    content.Item().PaddingTop(8).AlignRight().Width(190).Column(summary =>
                    {
                        void AddSummaryRow(string label, string value, bool bold = false, string? color = null)
                        {
                            summary.Item().PaddingVertical(1.5f).Row(r =>
                            {
                                var l = r.RelativeItem().Text(label);
                                var v = r.ConstantItem(85).AlignRight().Text(value);
                                if (bold)
                                {
                                    l.Bold().FontSize(9.5f);
                                    v.Bold().FontSize(9.5f);
                                }
                                if (color is not null)
                                {
                                    l.FontColor(color);
                                    v.FontColor(color);
                                }
                            });
                        }

                        AddSummaryRow("Tạm tính:", FormatVnd(order.Subtotal));

                        if (order.DiscountAmount > 0)
                        {
                            var discountLabel = string.IsNullOrWhiteSpace(order.VoucherCodeSnapshot)
                                ? "Giảm giá:"
                                : $"Giảm giá ({order.VoucherCodeSnapshot}):";
                            AddSummaryRow(discountLabel, $"-{FormatVnd(order.DiscountAmount)}");
                        }

                        AddSummaryRow("Phí giao hàng:", FormatVnd(order.ShippingFee));
                        summary.Item().PaddingVertical(2).LineHorizontal(0.75f).LineColor(SlateHex);
                        AddSummaryRow("TỔNG CỘNG:", FormatVnd(order.TotalAmount), bold: true, color: TealHex);

                        if (order.Channel == SalesChannel.POS && order.CashReceived.HasValue)
                        {
                            summary.Item().PaddingTop(3).LineHorizontal(0.5f).LineColor(BorderHex);
                            AddSummaryRow("Tiền khách đưa:", FormatVnd(order.CashReceived.Value));
                            AddSummaryRow("Tiền thừa trả khách:", FormatVnd(order.ChangeAmount ?? 0m));
                        }
                    });
                });

                page.Footer().Column(footer =>
                {
                    footer.Item().LineHorizontal(0.5f).LineColor(BorderHex);
                    footer.Item().PaddingTop(4).AlignCenter()
                        .Text("Cảm ơn quý khách đã mua hàng tại Shop Giải Khát!")
                        .FontSize(8)
                        .Italic()
                        .FontColor(MutedHex);
                    footer.Item().AlignCenter().Text(text =>
                    {
                        text.Span("Trang ").FontSize(7).FontColor(MutedHex);
                        text.CurrentPageNumber().FontSize(7).FontColor(MutedHex);
                        text.Span(" / ").FontSize(7).FontColor(MutedHex);
                        text.TotalPages().FontSize(7).FontColor(MutedHex);
                    });
                });
            });
        });

        return document.GeneratePdf();
    }

    private static string FormatVnd(decimal amount) =>
        $"{decimal.Round(amount, 0, MidpointRounding.AwayFromZero).ToString("#,##0", CultureInfo.InvariantCulture)} đ";

    private static string FormatPaymentMethod(PaymentMethod method) => method switch
    {
        PaymentMethod.COD => "Tiền mặt khi nhận hàng (COD)",
        PaymentMethod.VietQR => "Chuyển khoản VietQR",
        PaymentMethod.VNPay => "Cổng thanh toán VNPay",
        PaymentMethod.Cash => "Tiền mặt tại quầy",
        _ => method.ToString()
    };

    private static string FormatPaymentStatus(PaymentStatus status) => status switch
    {
        PaymentStatus.Pending => "Chờ thanh toán",
        PaymentStatus.Paid => "Đã thanh toán",
        PaymentStatus.Failed => "Thất bại",
        PaymentStatus.Refunded => "Đã hoàn tiền",
        _ => status.ToString()
    };

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
}
