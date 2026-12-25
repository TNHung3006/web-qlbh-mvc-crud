using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using ClosedXML.Excel;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Tests.Fixtures;

namespace ShopGiaiKhat.Tests.Inventory;

public class PurchaseAndReportTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public PurchaseAndReportTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private HttpClient CreateClient() => _factory.CreateClient();

    private async Task<(int SupplierId, Product First, Product Second)> CreateTestSupplierAndProductsAsync(
        int stock1 = 10,
        decimal cost1 = 10_000m,
        ProductStatus status1 = ProductStatus.Active,
        int stock2 = 0,
        decimal cost2 = 20_000m,
        ProductStatus status2 = ProductStatus.OutOfStock,
        int lowStockThreshold2 = 5)
    {
        await using var db = _factory.CreateDbContext();
        var suffix = Guid.NewGuid().ToString("N")[..8];

        var category = await db.Categories.FirstAsync();
        var brand = await db.Brands.FirstAsync();
        var unit = await db.Units.FirstAsync();

        var supplier = new Supplier
        {
            Name = $"NCC Test {suffix}",
            Phone = "0909123456",
            Email = $"ncc-{suffix}@example.com",
            Address = "123 Đường Test",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        db.Suppliers.Add(supplier);

        var p1 = new Product
        {
            Sku = $"PO1-{suffix}",
            Name = $"Nước Cam Test {suffix}",
            Slug = $"nuoc-cam-test-{suffix}",
            UnitPrice = 20_000m,
            CostPrice = cost1,
            StockQuantity = stock1,
            LowStockThreshold = 15,
            Status = status1,
            CategoryId = category.Id,
            BrandId = brand.Id,
            UnitId = unit.Id,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        var p2 = new Product
        {
            Sku = $"PO2-{suffix}",
            Name = $"Trà Đào Test {suffix}",
            Slug = $"tra-dao-test-{suffix}",
            UnitPrice = 35_000m,
            CostPrice = cost2,
            StockQuantity = stock2,
            LowStockThreshold = lowStockThreshold2,
            Status = status2,
            CategoryId = category.Id,
            BrandId = brand.Id,
            UnitId = unit.Id,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        db.Products.AddRange(p1, p2);
        await db.SaveChangesAsync();

        return (supplier.Id, p1, p2);
    }

    [Fact]
    public async Task CreateAndReceivePurchaseOrder_UpdatesStockWeightedAverageCostAndLogsTransactions()
    {
        var (supplierId, p1, p2) = await CreateTestSupplierAndProductsAsync(
            stock1: 10, cost1: 10_000m, status1: ProductStatus.Active,
            stock2: 0, cost2: 20_000m, status2: ProductStatus.OutOfStock);

        // Weighted avg for p1: ((10 * 10000) + (20 * 12500)) / 30 = 350000 / 30 = 11666.67 -> 11667
        const int qty1 = 20;
        const decimal importPrice1 = 12_500m;
        const int qty2 = 15;
        const decimal importPrice2 = 18_000m;

        using var client = CreateClient();
        await AuthTestHelper.LoginAsAsync(client, "kho1", "Staff@123");

        var createResp = await client.PostAsJsonAsync("/api/v1/purchase-orders", new
        {
            supplierId,
            note = "Nhập hàng kiểm thử",
            items = new[]
            {
                new { productId = p1.Id, quantity = qty1, importUnitPrice = importPrice1 },
                new { productId = p2.Id, quantity = qty2, importUnitPrice = importPrice2 }
            }
        });

        createResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var createDoc = await AuthTestHelper.ReadJsonAsync(createResp);
        var poData = createDoc.RootElement.GetProperty("data");
        var poId = poData.GetProperty("id").GetInt32();
        var orderCode = poData.GetProperty("orderCode").GetString();
        orderCode.Should().StartWith("PN");
        poData.GetProperty("status").GetString().Should().Be("Ordered");
        poData.GetProperty("totalAmount").GetDecimal().Should().Be((qty1 * importPrice1) + (qty2 * importPrice2));

        var receiveResp = await client.PostAsync($"/api/v1/purchase-orders/{poId}/receive", null);
        receiveResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var receiveDoc = await AuthTestHelper.ReadJsonAsync(receiveResp);
        receiveDoc.RootElement.GetProperty("data").GetProperty("status").GetString().Should().Be("Received");
        receiveDoc.RootElement.GetProperty("data").GetProperty("receivedAt").ValueKind.Should().NotBe(JsonValueKind.Null);

        await using var db = _factory.CreateDbContext();
        var updatedP1 = await db.Products.AsNoTracking().SingleAsync(x => x.Id == p1.Id);
        updatedP1.StockQuantity.Should().Be(30);
        updatedP1.CostPrice.Should().Be(11_667m);
        updatedP1.Status.Should().Be(ProductStatus.Active);

        var updatedP2 = await db.Products.AsNoTracking().SingleAsync(x => x.Id == p2.Id);
        updatedP2.StockQuantity.Should().Be(15);
        updatedP2.CostPrice.Should().Be(18_000m);
        updatedP2.Status.Should().Be(ProductStatus.Active); // Restocked from OutOfStock -> Active

        var txLogs = await db.InventoryTransactions
            .AsNoTracking()
            .Where(t => t.ReferenceCode == orderCode)
            .OrderBy(t => t.ProductId)
            .ToListAsync();

        txLogs.Should().HaveCount(2);
        txLogs[0].Reason.Should().Be(InventoryReason.PurchaseImport);
        txLogs[0].ProductId.Should().Be(p1.Id);
        txLogs[0].ChangeQuantity.Should().Be(qty1);
        txLogs[0].StockBefore.Should().Be(10);
        txLogs[0].StockAfter.Should().Be(30);

        txLogs[1].Reason.Should().Be(InventoryReason.PurchaseImport);
        txLogs[1].ProductId.Should().Be(p2.Id);
        txLogs[1].ChangeQuantity.Should().Be(qty2);
        txLogs[1].StockBefore.Should().Be(0);
        txLogs[1].StockAfter.Should().Be(15);
    }

    [Fact]
    public async Task ReceivePurchaseOrder_SecondTime_Returns409ConflictWithoutDoubleRestock()
    {
        var (supplierId, p1, _) = await CreateTestSupplierAndProductsAsync(
            stock1: 5, cost1: 10_000m, status1: ProductStatus.Active);

        using var client = CreateClient();
        await AuthTestHelper.LoginAsAsync(client, "admin", "Admin@123");

        var createResp = await client.PostAsJsonAsync("/api/v1/purchase-orders", new
        {
            supplierId,
            items = new[]
            {
                new { productId = p1.Id, quantity = 10, importUnitPrice = 15_000m }
            }
        });
        createResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var createDoc = await AuthTestHelper.ReadJsonAsync(createResp);
        var poId = createDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();
        var orderCode = createDoc.RootElement.GetProperty("data").GetProperty("orderCode").GetString();

        var firstReceive = await client.PostAsync($"/api/v1/purchase-orders/{poId}/receive", null);
        firstReceive.StatusCode.Should().Be(HttpStatusCode.OK);

        var secondReceive = await client.PostAsync($"/api/v1/purchase-orders/{poId}/receive", null);
        secondReceive.StatusCode.Should().Be(HttpStatusCode.Conflict);

        await using var db = _factory.CreateDbContext();
        var product = await db.Products.AsNoTracking().SingleAsync(x => x.Id == p1.Id);
        product.StockQuantity.Should().Be(15);
        product.CostPrice.Should().Be(13_333m); // ((5*10000)+(10*15000))/15 = 13333.33 -> 13333

        var logs = await db.InventoryTransactions.AsNoTracking()
            .Where(t => t.ReferenceCode == orderCode)
            .ToListAsync();
        logs.Should().HaveCount(1);
    }

    [Fact]
    public async Task CancelPurchaseOrder_PreventsReceivingAndDoubleCancel()
    {
        var (supplierId, p1, _) = await CreateTestSupplierAndProductsAsync(stock1: 5, cost1: 10_000m);

        using var client = CreateClient();
        await AuthTestHelper.LoginAsAsync(client, "kho1", "Staff@123");

        var createResp = await client.PostAsJsonAsync("/api/v1/purchase-orders", new
        {
            supplierId,
            status = "Draft",
            items = new[]
            {
                new { productId = p1.Id, quantity = 5, importUnitPrice = 10_000m }
            }
        });
        createResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var createDoc = await AuthTestHelper.ReadJsonAsync(createResp);
        var poId = createDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();
        createDoc.RootElement.GetProperty("data").GetProperty("status").GetString().Should().Be("Draft");

        var cancelResp = await client.PostAsync($"/api/v1/purchase-orders/{poId}/cancel", null);
        cancelResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var cancelDoc = await AuthTestHelper.ReadJsonAsync(cancelResp);
        cancelDoc.RootElement.GetProperty("data").GetProperty("status").GetString().Should().Be("Cancelled");

        var receiveCancelled = await client.PostAsync($"/api/v1/purchase-orders/{poId}/receive", null);
        receiveCancelled.StatusCode.Should().Be(HttpStatusCode.Conflict);

        var cancelAgain = await client.PostAsync($"/api/v1/purchase-orders/{poId}/cancel", null);
        cancelAgain.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task InventoryAdjust_HandlesPositiveNegativeAndRejectsNegativeStockOrInvalidInput()
    {
        var (_, p1, p2) = await CreateTestSupplierAndProductsAsync(
            stock1: 5, cost1: 10_000m, status1: ProductStatus.Active,
            stock2: 1, cost2: 12_000m, status2: ProductStatus.Active, lowStockThreshold2: 10);

        using var client = CreateClient();
        await AuthTestHelper.LoginAsAsync(client, "kho1", "Staff@123");

        // Reject blank note
        var blankNote = await client.PostAsJsonAsync("/api/v1/inventory/adjust", new
        {
            productId = p1.Id,
            deltaQuantity = -1,
            note = "   "
        });
        blankNote.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Reject zero delta
        var zeroDelta = await client.PostAsJsonAsync("/api/v1/inventory/adjust", new
        {
            productId = p1.Id,
            deltaQuantity = 0,
            note = "Không thay đổi"
        });
        zeroDelta.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Reject negative resulting stock -> 409 Conflict
        var negativeStock = await client.PostAsJsonAsync("/api/v1/inventory/adjust", new
        {
            productId = p1.Id,
            deltaQuantity = -10,
            note = "Xuất hỏng quá tồn kho"
        });
        negativeStock.StatusCode.Should().Be(HttpStatusCode.Conflict);

        // Valid adjustment
        var okAdjust = await client.PostAsJsonAsync("/api/v1/inventory/adjust", new
        {
            productId = p1.Id,
            deltaQuantity = -3,
            note = "Kiểm kê hụt 3 chai"
        });
        okAdjust.StatusCode.Should().Be(HttpStatusCode.OK);

        await using (var db = _factory.CreateDbContext())
        {
            var prod = await db.Products.AsNoTracking().SingleAsync(x => x.Id == p1.Id);
            prod.StockQuantity.Should().Be(2);
        }

        // Low-stock list includes p1 and p2 ordered by StockQuantity ASC
        var lowStockResp = await client.GetAsync("/api/v1/inventory/low-stock");
        lowStockResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var lowStockDoc = await AuthTestHelper.ReadJsonAsync(lowStockResp);
        var lowItems = lowStockDoc.RootElement.GetProperty("data").EnumerateArray().ToList();
        var ids = lowItems.Select(x => x.GetProperty("id").GetInt32()).ToList();
        ids.Should().Contain(p1.Id);
        ids.Should().Contain(p2.Id);
        ids.IndexOf(p2.Id).Should().BeLessThan(ids.IndexOf(p1.Id)); // p2 stock 1 < p1 stock 2

        // Transactions filter by productId and reason
        var txResp = await client.GetAsync($"/api/v1/inventory/transactions?productId={p1.Id}&reason=ManualAdjustment");
        txResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var txDoc = await AuthTestHelper.ReadJsonAsync(txResp);
        var txItems = txDoc.RootElement.GetProperty("data").GetProperty("items").EnumerateArray().ToList();
        txItems.Should().HaveCount(1);
        txItems[0].GetProperty("changeQuantity").GetInt32().Should().Be(-3);
        txItems[0].GetProperty("stockBefore").GetInt32().Should().Be(5);
        txItems[0].GetProperty("stockAfter").GetInt32().Should().Be(2);
        txItems[0].GetProperty("note").GetString().Should().Be("Kiểm kê hụt 3 chai");
    }

    [Fact]
    public async Task PurchaseOrdersAndInventory_EnforceRoleAuthorization()
    {
        using var cashierClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");

        (await cashierClient.GetAsync("/api/v1/purchase-orders")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await cashierClient.GetAsync("/api/v1/inventory/transactions")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await cashierClient.GetAsync("/api/v1/inventory/low-stock")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        using var customerClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");

        (await customerClient.GetAsync("/api/v1/purchase-orders")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await customerClient.GetAsync("/api/v1/inventory/transactions")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task ReportsDashboardAndExports_CalculateCompletedOnlyEnforceRbacAndProduceValidFiles()
    {
        // Use a dedicated isolated historical date window to avoid interference from seeded orders
        var fromParam = "2025-01-01";
        var toParam = "2025-01-31";
        var suffix = Guid.NewGuid().ToString("N")[..8];

        await using (var db = _factory.CreateDbContext())
        {
            var product = await db.Products.FirstAsync();
            var unit = await db.Units.FirstAsync();
            var customer = await db.Users.FirstAsync(u => u.Username == "khach1");

            SalesOrder BuildOrder(
                string codeTag,
                SalesChannel channel,
                OrderStatus orderStatus,
                PaymentStatus paymentStatus,
                DateTime completedOrCreatedAt,
                int qty,
                decimal unitPrice,
                decimal costPrice,
                decimal discount = 0m,
                decimal shipping = 0m)
            {
                var subtotal = qty * unitPrice;
                var total = subtotal - discount + shipping;
                return new SalesOrder
                {
                    OrderCode = $"RPT-{codeTag}-{suffix}",
                    Channel = channel,
                    CustomerId = customer.Id,
                    RecipientName = $"Khách {codeTag}",
                    RecipientPhone = "0901234567",
                    PaymentMethod = channel == SalesChannel.POS ? PaymentMethod.Cash : PaymentMethod.COD,
                    PaymentStatus = paymentStatus,
                    OrderStatus = orderStatus,
                    Subtotal = subtotal,
                    DiscountAmount = discount,
                    ShippingFee = shipping,
                    TotalAmount = total,
                    CompletedAt = orderStatus == OrderStatus.Completed ? completedOrCreatedAt : null,
                    CreatedAt = completedOrCreatedAt,
                    UpdatedAt = completedOrCreatedAt,
                    Items = new List<SalesOrderItem>
                    {
                        new()
                        {
                            ProductId = product.Id,
                            ProductNameSnapshot = product.Name,
                            UnitNameSnapshot = unit.Name,
                            UnitPriceSnapshot = unitPrice,
                            CostPriceSnapshot = costPrice,
                            Quantity = qty,
                            LineTotal = subtotal
                        }
                    }
                };
            }

            // Completed Online order: Revenue = 2*20000 - 5000 + 20000 = 55000, Cost = 2*12000 = 24000, Profit = 31000
            var completedOnline = BuildOrder("C1", SalesChannel.Online, OrderStatus.Completed, PaymentStatus.Paid,
                new DateTime(2025, 1, 10, 5, 0, 0, DateTimeKind.Utc), qty: 2, unitPrice: 20_000m, costPrice: 12_000m,
                discount: 5_000m, shipping: 20_000m);

            // Completed POS order: Revenue = 3*25000 = 75000, Cost = 3*15000 = 45000, Profit = 30000
            var completedPos = BuildOrder("C2", SalesChannel.POS, OrderStatus.Completed, PaymentStatus.Paid,
                new DateTime(2025, 1, 15, 8, 0, 0, DateTimeKind.Utc), qty: 3, unitPrice: 25_000m, costPrice: 15_000m);

            // Excluded orders (must NOT be counted!)
            var pending = BuildOrder("P1", SalesChannel.Online, OrderStatus.Pending, PaymentStatus.Pending,
                new DateTime(2025, 1, 12, 5, 0, 0, DateTimeKind.Utc), qty: 10, unitPrice: 20_000m, costPrice: 10_000m);
            var cancelled = BuildOrder("X1", SalesChannel.Online, OrderStatus.Cancelled, PaymentStatus.Failed,
                new DateTime(2025, 1, 13, 5, 0, 0, DateTimeKind.Utc), qty: 10, unitPrice: 20_000m, costPrice: 10_000m);
            var refunded = BuildOrder("R1", SalesChannel.Online, OrderStatus.Cancelled, PaymentStatus.Refunded,
                new DateTime(2025, 1, 14, 5, 0, 0, DateTimeKind.Utc), qty: 10, unitPrice: 20_000m, costPrice: 10_000m);
            var shipping = BuildOrder("S1", SalesChannel.Online, OrderStatus.Shipping, PaymentStatus.Paid,
                new DateTime(2025, 1, 16, 5, 0, 0, DateTimeKind.Utc), qty: 10, unitPrice: 20_000m, costPrice: 10_000m);

            db.SalesOrders.AddRange(completedOnline, completedPos, pending, cancelled, refunded, shipping);
            await db.SaveChangesAsync();
        }

        // Expected totals: Revenue = 130000, Cost = 69000, Profit = 61000, Margin = round(61000/130000*100, 2) = 46.92%
        using var adminClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");

        var adminDashResp = await adminClient.GetAsync($"/api/v1/reports/dashboard?from={fromParam}&to={toParam}&groupBy=day");
        adminDashResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var adminDoc = await AuthTestHelper.ReadJsonAsync(adminDashResp);
        var adminData = adminDoc.RootElement.GetProperty("data");

        adminData.GetProperty("totalRevenue").GetDecimal().Should().Be(130_000m);
        adminData.GetProperty("totalOrders").GetInt32().Should().Be(2);
        adminData.GetProperty("onlineOrders").GetInt32().Should().Be(1);
        adminData.GetProperty("posOrders").GetInt32().Should().Be(1);
        adminData.GetProperty("averageOrderValue").GetDecimal().Should().Be(65_000m);
        adminData.GetProperty("totalCost").GetDecimal().Should().Be(69_000m);
        adminData.GetProperty("grossProfit").GetDecimal().Should().Be(61_000m);
        adminData.GetProperty("profitMarginPercent").GetDecimal().Should().Be(46.92m);
        adminData.GetProperty("timeSeries").GetArrayLength().Should().Be(2);
        adminData.GetProperty("timeSeries")[0].GetProperty("cost").ValueKind.Should().Be(JsonValueKind.Number);
        adminData.GetProperty("timeSeries")[0].GetProperty("grossProfit").ValueKind.Should().Be(JsonValueKind.Number);
        adminData.GetProperty("topProducts")[0].GetProperty("cost").ValueKind.Should().Be(JsonValueKind.Number);
        adminData.GetProperty("topProducts")[0].GetProperty("grossProfit").ValueKind.Should().Be(JsonValueKind.Number);
        adminData.GetProperty("recentOrders").GetArrayLength().Should().Be(2);

        // Cashier MUST NOT see cost/profit fields anywhere
        using var cashierClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");

        var cashierDashResp = await cashierClient.GetAsync($"/api/v1/reports/dashboard?from={fromParam}&to={toParam}&groupBy=day");
        cashierDashResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var cashierDoc = await AuthTestHelper.ReadJsonAsync(cashierDashResp);
        var cashierData = cashierDoc.RootElement.GetProperty("data");

        cashierData.GetProperty("totalRevenue").GetDecimal().Should().Be(130_000m);
        cashierData.GetProperty("totalOrders").GetInt32().Should().Be(2);
        cashierData.GetProperty("totalCost").ValueKind.Should().Be(JsonValueKind.Null);
        cashierData.GetProperty("grossProfit").ValueKind.Should().Be(JsonValueKind.Null);
        cashierData.GetProperty("profitMarginPercent").ValueKind.Should().Be(JsonValueKind.Null);

        foreach (var point in cashierData.GetProperty("timeSeries").EnumerateArray())
        {
            point.GetProperty("cost").ValueKind.Should().Be(JsonValueKind.Null);
            point.GetProperty("grossProfit").ValueKind.Should().Be(JsonValueKind.Null);
        }

        foreach (var tp in cashierData.GetProperty("topProducts").EnumerateArray())
        {
            tp.GetProperty("cost").ValueKind.Should().Be(JsonValueKind.Null);
            tp.GetProperty("grossProfit").ValueKind.Should().Be(JsonValueKind.Null);
        }

        // Cashier is FORBIDDEN from exports
        (await cashierClient.GetAsync($"/api/v1/reports/export/excel?from={fromParam}&to={toParam}"))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await cashierClient.GetAsync($"/api/v1/reports/export/pdf?from={fromParam}&to={toParam}"))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Admin Excel export -> valid ClosedXML workbook with exact 3 worksheets
        var excelResp = await adminClient.GetAsync($"/api/v1/reports/export/excel?from={fromParam}&to={toParam}");
        excelResp.StatusCode.Should().Be(HttpStatusCode.OK);
        excelResp.Content.Headers.ContentType!.MediaType.Should()
            .Be("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        var excelBytes = await excelResp.Content.ReadAsByteArrayAsync();
        excelBytes.Length.Should().BeGreaterThan(1000);

        using (var ms = new MemoryStream(excelBytes))
        using (var wb = new XLWorkbook(ms))
        {
            wb.Worksheets.Select(ws => ws.Name).Should()
                .Equal("Tổng quan", "Chi tiết đơn hàng", "Top sản phẩm");
            wb.Worksheet("Chi tiết đơn hàng").RowsUsed().Count().Should().BeGreaterThanOrEqualTo(3); // header + 2 orders
        }

        // Admin PDF export -> valid %PDF- bytes
        var pdfResp = await adminClient.GetAsync($"/api/v1/reports/export/pdf?from={fromParam}&to={toParam}");
        pdfResp.StatusCode.Should().Be(HttpStatusCode.OK);
        pdfResp.Content.Headers.ContentType!.MediaType.Should().Be("application/pdf");
        var pdfBytes = await pdfResp.Content.ReadAsByteArrayAsync();
        pdfBytes.Length.Should().BeGreaterThan(1000);
        Encoding.ASCII.GetString(pdfBytes.Take(5).ToArray()).Should().Be("%PDF-");
    }
}
