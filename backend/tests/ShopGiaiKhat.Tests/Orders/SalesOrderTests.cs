using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.Data.Seed;
using ShopGiaiKhat.Api.Services.Orders;
using ShopGiaiKhat.Tests.Fixtures;

namespace ShopGiaiKhat.Tests.Orders;

public class SalesOrderTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public SalesOrderTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    /// <summary>
    /// Creates a file-backed SQLite factory so multiple HttpClient requests execute on
    /// separate SqliteConnection instances with real concurrent DB locking.
    /// </summary>
    private sealed class ConcurrentSqliteFactory : WebApplicationFactory<Program>
    {
        public string DbPath { get; }

        public ConcurrentSqliteFactory()
        {
            DbPath = Path.Combine(Path.GetTempPath(), $"sgk_orders_{Guid.NewGuid():N}.db");
        }

        private string ConnectionString =>
            new SqliteConnectionStringBuilder
            {
                DataSource = DbPath,
                Mode = SqliteOpenMode.ReadWriteCreate,
                DefaultTimeout = 10
            }.ToString();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");

            builder.ConfigureAppConfiguration((_, configBuilder) =>
            {
                configBuilder.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Jwt:Issuer"] = "ShopGiaiKhat",
                    ["Jwt:Audience"] = "ShopGiaiKhat.Client",
                    ["Jwt:SecretKey"] = "TestOnlySigningKey_DoNotUseInProduction_0123456789abcdef01234567",
                    ["Jwt:AccessTokenMinutes"] = "15",
                    ["Jwt:RefreshTokenDays"] = "7",
                    ["Cors:AllowedOrigins:0"] = "http://localhost:3000"
                });
            });

            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<AppDbContext>>();
                services.RemoveAll<AppDbContext>();

                services.AddDbContext<AppDbContext>(options =>
                    options.UseSqlite(ConnectionString));

                using var scope = services.BuildServiceProvider().CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                db.Database.EnsureCreated();
                db.Database.ExecuteSqlRaw("PRAGMA journal_mode=WAL;");
                DbSeeder.SeedAsync(db).GetAwaiter().GetResult();
            });
        }

        public AppDbContext CreateDbContext()
        {
            var scope = Services.CreateScope();
            return scope.ServiceProvider.GetRequiredService<AppDbContext>();
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            if (disposing)
            {
                SqliteConnection.ClearAllPools();
                TryDelete(DbPath);
                TryDelete($"{DbPath}-wal");
                TryDelete($"{DbPath}-shm");
            }
        }

        private static void TryDelete(string path)
        {
            try
            {
                if (File.Exists(path))
                {
                    File.Delete(path);
                }
            }
            catch
            {
                // Ignore temp cleanup races on Windows.
            }
        }
    }

    private static async Task<int> CreateTestCustomerAsync(
        IServiceProvider services,
        string username,
        string password = "Customer@123")
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var existing = await db.Users.FirstOrDefaultAsync(u => u.Username == username);
        if (existing is not null)
        {
            return existing.Id;
        }

        var wardId = await db.Wards.OrderBy(w => w.Id).Select(w => (int?)w.Id).FirstAsync();
        var user = new User
        {
            Username = username,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password, 4),
            FullName = $"Test {username}",
            Phone = "0912345678",
            Email = $"{username}@example.com",
            Address = "123 Test St",
            WardId = wardId,
            Role = UserRole.Customer,
            IsActive = true,
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user.Id;
    }

    private static async Task<(int ProductId, int WardId)> SeedProductAsync(
        IServiceProvider services,
        decimal unitPrice,
        decimal? salePrice,
        decimal costPrice,
        int stockQuantity,
        ProductStatus status = ProductStatus.Active)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var categoryId = await db.Categories.Select(c => c.Id).FirstAsync();
        var brandId = await db.Brands.Select(b => b.Id).FirstAsync();
        var unitId = await db.Units.Select(u => u.Id).FirstAsync();
        var wardId = await db.Wards.Select(w => w.Id).FirstAsync();

        var suffix = Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
        var product = new Product
        {
            Sku = $"SKU-{suffix}",
            Name = $"Nước test {suffix}",
            Slug = $"nuoc-test-{suffix.ToLowerInvariant()}",
            UnitPrice = unitPrice,
            SalePrice = salePrice,
            CostPrice = costPrice,
            StockQuantity = stockQuantity,
            LowStockThreshold = 5,
            Status = status,
            CategoryId = categoryId,
            BrandId = brandId,
            UnitId = unitId,
            RowVersion = RandomNumberGenerator.GetBytes(8),
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        db.Products.Add(product);
        await db.SaveChangesAsync();
        return (product.Id, wardId);
    }

    private static async Task<(int VoucherId, string Code)> SeedVoucherAsync(
        IServiceProvider services,
        DiscountType type = DiscountType.FixedAmount,
        decimal value = 10_000m,
        decimal minOrder = 0m,
        int? usageLimit = 10,
        int? usageLimitPerUser = 1,
        decimal? maxDiscount = null)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var code = $"VC{Guid.NewGuid():N}"[..10].ToUpperInvariant();
        var now = DateTime.UtcNow;

        var voucher = new Voucher
        {
            Code = code,
            Name = $"Voucher {code}",
            DiscountType = type,
            DiscountValue = value,
            MaxDiscountAmount = maxDiscount,
            MinOrderAmount = minOrder,
            UsageLimit = usageLimit,
            UsageLimitPerUser = usageLimitPerUser,
            UsedCount = 0,
            StartAt = now.AddDays(-1),
            EndAt = now.AddDays(1),
            IsActive = true,
            IsDeleted = false,
            RowVersion = RandomNumberGenerator.GetBytes(8),
            CreatedAt = now,
            UpdatedAt = now
        };

        db.Vouchers.Add(voucher);
        await db.SaveChangesAsync();
        return (voucher.Id, code);
    }

    private static HttpClient CreateCookieClient(WebApplicationFactory<Program> factory)
        => factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            HandleCookies = true
        });

    [Fact]
    public async Task Checkout_UsesDbPrices_IgnoresTamperedClientValues_AppliesShippingAndVoucher_AndHidesCostPriceSnapshot()
    {
        var customerName = $"chk_{Guid.NewGuid():N}"[..14];
        var customerId = await CreateTestCustomerAsync(_factory.Services, customerName);
        var (productId, wardId) = await SeedProductAsync(_factory.Services, unitPrice: 50_000m, salePrice: 40_000m, costPrice: 25_000m, stockQuantity: 20);
        var (voucherId, voucherCode) = await SeedVoucherAsync(_factory.Services, DiscountType.FixedAmount, value: 15_000m, minOrder: 50_000m, usageLimit: 5);

        using var client = CreateCookieClient(_factory);
        await AuthTestHelper.LoginAsAsync(client, customerName, "Customer@123");

        // Send duplicate product lines (2 + 1 = 3 -> 3 * 40,000 = 120,000 < 200,000 -> ship 20,000)
        // Plus tampered price/total/customerId fields that MUST be ignored by server.
        var response = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            customerId = 99999,
            recipientName = "Nguyễn Văn Test",
            recipientPhone = "0901234567",
            shippingAddress = "10 Nguyễn Huệ",
            wardId,
            paymentMethod = "VietQR",
            voucherCode,
            subtotal = 1,
            discountAmount = 999999,
            shippingFee = 0,
            totalAmount = 1,
            items = new[]
            {
                new { productId, quantity = 2, unitPrice = 1, price = 1 },
                new { productId, quantity = 1, unitPrice = 1, price = 1 }
            }
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var rawBody = await response.Content.ReadAsStringAsync();
        rawBody.Should().NotContain("costPriceSnapshot", "Customer must never see cost price snapshot");
        rawBody.Should().NotContain("CostPriceSnapshot");

        using var doc = JsonDocument.Parse(rawBody);
        var data = doc.RootElement.GetProperty("data");
        var orderCode = data.GetProperty("orderCode").GetString()!;
        orderCode.Should().StartWith("DH");
        data.GetProperty("subtotal").GetDecimal().Should().Be(120_000m);
        data.GetProperty("discountAmount").GetDecimal().Should().Be(15_000m);
        data.GetProperty("shippingFee").GetDecimal().Should().Be(20_000m);
        data.GetProperty("totalAmount").GetDecimal().Should().Be(125_000m);
        data.GetProperty("paymentMethod").GetString().Should().Be("VietQR");
        data.GetProperty("paymentStatus").GetString().Should().Be("Pending");
        data.GetProperty("orderStatus").GetString().Should().Be("Pending");
        data.GetProperty("paymentExpiresAt").ValueKind.Should().Be(JsonValueKind.String);
        data.GetProperty("items").GetArrayLength().Should().Be(1, "duplicate product lines must be merged");
        data.GetProperty("items")[0].GetProperty("quantity").GetInt32().Should().Be(3);

        // Verify DB side effects
        using var db = _factory.CreateDbContext();
        var order = await db.SalesOrders.Include(o => o.Items).FirstAsync(o => o.OrderCode == orderCode);
        order.CustomerId.Should().Be(customerId);
        order.Items.Single().CostPriceSnapshot.Should().Be(25_000m);
        order.Items.Single().UnitPriceSnapshot.Should().Be(40_000m);
        order.Items.Single().LineTotal.Should().Be(120_000m);

        var product = await db.Products.AsNoTracking().FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(17);

        var voucher = await db.Vouchers.AsNoTracking().FirstAsync(v => v.Id == voucherId);
        voucher.UsedCount.Should().Be(1);

        var invTx = await db.InventoryTransactions.AsNoTracking()
            .FirstAsync(t => t.ReferenceCode == orderCode && t.ProductId == productId);
        invTx.Reason.Should().Be(InventoryReason.OnlineSale);
        invTx.ChangeQuantity.Should().Be(-3);
        invTx.StockBefore.Should().Be(20);
        invTx.StockAfter.Should().Be(17);
    }

    [Fact]
    public async Task Checkout_FreeShippingAtOrAbove200k_AndRejectsCashOrInvalidInputs()
    {
        var customerName = $"shp_{Guid.NewGuid():N}"[..14];
        await CreateTestCustomerAsync(_factory.Services, customerName);
        var (productId, wardId) = await SeedProductAsync(_factory.Services, unitPrice: 100_000m, salePrice: null, costPrice: 60_000m, stockQuantity: 10);

        using var client = CreateCookieClient(_factory);
        await AuthTestHelper.LoginAsAsync(client, customerName, "Customer@123");

        // Reject Cash on online checkout
        var cashResp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Test",
            recipientPhone = "0901234567",
            shippingAddress = "10 Lê Lợi",
            wardId,
            paymentMethod = "Cash",
            items = new[] { new { productId, quantity = 1 } }
        });
        cashResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Reject qty <= 0
        var zeroQtyResp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Test",
            recipientPhone = "0901234567",
            shippingAddress = "10 Lê Lợi",
            wardId,
            paymentMethod = "COD",
            items = new[] { new { productId, quantity = 0 } }
        });
        zeroQtyResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Reject empty items
        var emptyResp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Test",
            recipientPhone = "0901234567",
            shippingAddress = "10 Lê Lợi",
            wardId,
            paymentMethod = "COD",
            items = Array.Empty<object>()
        });
        emptyResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Reject nonexistent ward
        var badWardResp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Test",
            recipientPhone = "0901234567",
            shippingAddress = "10 Lê Lợi",
            wardId = 999999,
            paymentMethod = "COD",
            items = new[] { new { productId, quantity = 1 } }
        });
        badWardResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Exact 200,000 subtotal with COD -> free shipping, PaymentExpiresAt = null
        var okResp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Test FreeShip",
            recipientPhone = "0901234567",
            shippingAddress = "10 Lê Lợi",
            wardId,
            paymentMethod = "COD",
            items = new[] { new { productId, quantity = 2 } }
        });
        okResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var doc = await AuthTestHelper.ReadJsonAsync(okResp);
        var data = doc.RootElement.GetProperty("data");
        data.GetProperty("subtotal").GetDecimal().Should().Be(200_000m);
        data.GetProperty("shippingFee").GetDecimal().Should().Be(0m);
        data.GetProperty("totalAmount").GetDecimal().Should().Be(200_000m);
        data.GetProperty("paymentExpiresAt").ValueKind.Should().Be(JsonValueKind.Null);
    }

    [Fact]
    public async Task Checkout_ConcurrentStockRace_AllowsExactlyOneOrder_Returns409ForLoser_AndNoOrphanOrder()
    {
        using var concurrentFactory = new ConcurrentSqliteFactory();
        var userA = $"raceA_{Guid.NewGuid():N}"[..14];
        var userB = $"raceB_{Guid.NewGuid():N}"[..14];
        await CreateTestCustomerAsync(concurrentFactory.Services, userA);
        await CreateTestCustomerAsync(concurrentFactory.Services, userB);
        var (productId, wardId) = await SeedProductAsync(concurrentFactory.Services, unitPrice: 20_000m, salePrice: null, costPrice: 10_000m, stockQuantity: 5);

        using var clientA = CreateCookieClient(concurrentFactory);
        using var clientB = CreateCookieClient(concurrentFactory);
        await AuthTestHelper.LoginAsAsync(clientA, userA, "Customer@123");
        await AuthTestHelper.LoginAsAsync(clientB, userB, "Customer@123");

        var payload = new
        {
            recipientName = "Khách Race",
            recipientPhone = "0901234567",
            shippingAddress = "123 Race St",
            wardId,
            paymentMethod = "COD",
            items = new[] { new { productId, quantity = 4 } }
        };

        var taskA = clientA.PostAsJsonAsync("/api/v1/orders/checkout", payload);
        var taskB = clientB.PostAsJsonAsync("/api/v1/orders/checkout", payload);
        var responses = await Task.WhenAll(taskA, taskB);

        var statuses = responses.Select(r => r.StatusCode).OrderBy(s => s).ToList();
        statuses.Should().BeEquivalentTo(new[] { HttpStatusCode.Created, HttpStatusCode.Conflict });

        using var db = concurrentFactory.CreateDbContext();
        var product = await db.Products.AsNoTracking().FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(1);

        var ordersForProduct = await db.SalesOrderItems
            .AsNoTracking()
            .Where(i => i.ProductId == productId)
            .ToListAsync();
        ordersForProduct.Should().HaveCount(1);
    }

    [Fact]
    public async Task Checkout_ConcurrentVoucherLastUseRace_AllowsExactlyOneOrder_Returns409ForLoser()
    {
        using var concurrentFactory = new ConcurrentSqliteFactory();
        var userA = $"vcA_{Guid.NewGuid():N}"[..14];
        var userB = $"vcB_{Guid.NewGuid():N}"[..14];
        await CreateTestCustomerAsync(concurrentFactory.Services, userA);
        await CreateTestCustomerAsync(concurrentFactory.Services, userB);
        var (productId, wardId) = await SeedProductAsync(concurrentFactory.Services, unitPrice: 50_000m, salePrice: null, costPrice: 25_000m, stockQuantity: 50);
        var (voucherId, voucherCode) = await SeedVoucherAsync(concurrentFactory.Services, DiscountType.FixedAmount, value: 10_000m, minOrder: 0m, usageLimit: 1, usageLimitPerUser: 1);

        using var clientA = CreateCookieClient(concurrentFactory);
        using var clientB = CreateCookieClient(concurrentFactory);
        await AuthTestHelper.LoginAsAsync(clientA, userA, "Customer@123");
        await AuthTestHelper.LoginAsAsync(clientB, userB, "Customer@123");

        var payload = new
        {
            recipientName = "Khách Voucher",
            recipientPhone = "0901234567",
            shippingAddress = "123 Voucher St",
            wardId,
            paymentMethod = "COD",
            voucherCode,
            items = new[] { new { productId, quantity = 1 } }
        };

        var responses = await Task.WhenAll(
            clientA.PostAsJsonAsync("/api/v1/orders/checkout", payload),
            clientB.PostAsJsonAsync("/api/v1/orders/checkout", payload));

        var statuses = responses.Select(r => r.StatusCode).ToList();
        statuses.Should().Contain(HttpStatusCode.Created);
        statuses.Should().Contain(HttpStatusCode.Conflict);

        using var db = concurrentFactory.CreateDbContext();
        var voucher = await db.Vouchers.AsNoTracking().FirstAsync(v => v.Id == voucherId);
        voucher.UsedCount.Should().Be(1);

        var product = await db.Products.AsNoTracking().FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(49, "losing order transaction must roll back its stock deduction");

        var ordersUsingVoucher = await db.SalesOrders.AsNoTracking().Where(o => o.VoucherId == voucherId).ToListAsync();
        ordersUsingVoucher.Should().HaveCount(1);
    }

    [Fact]
    public async Task IdorProtection_CustomerCannotViewOrCancelAnotherCustomersOrder()
    {
        var userA = $"idorA_{Guid.NewGuid():N}"[..14];
        var userB = $"idorB_{Guid.NewGuid():N}"[..14];
        await CreateTestCustomerAsync(_factory.Services, userA);
        await CreateTestCustomerAsync(_factory.Services, userB);
        var (productId, wardId) = await SeedProductAsync(_factory.Services, unitPrice: 30_000m, salePrice: null, costPrice: 15_000m, stockQuantity: 10);

        using var clientA = CreateCookieClient(_factory);
        using var clientB = CreateCookieClient(_factory);
        await AuthTestHelper.LoginAsAsync(clientA, userA, "Customer@123");
        await AuthTestHelper.LoginAsAsync(clientB, userB, "Customer@123");

        var createResp = await clientB.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Customer B",
            recipientPhone = "0902222222",
            shippingAddress = "22 B St",
            wardId,
            paymentMethod = "COD",
            items = new[] { new { productId, quantity = 1 } }
        });
        createResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var createDoc = await AuthTestHelper.ReadJsonAsync(createResp);
        var orderId = createDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();
        var orderCode = createDoc.RootElement.GetProperty("data").GetProperty("orderCode").GetString()!;

        // Customer A tries to view B's order -> 403
        var viewResp = await clientA.GetAsync($"/api/v1/orders/{orderCode}");
        viewResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Customer A tries to cancel B's order -> 403
        var cancelResp = await clientA.PostAsJsonAsync($"/api/v1/orders/{orderId}/cancel", new { reason = "Hủy hộ" });
        cancelResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Customer B CAN view and cancel own pending unpaid order -> 200
        var bViewResp = await clientB.GetAsync($"/api/v1/orders/{orderCode}");
        bViewResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var bCancelResp = await clientB.PostAsJsonAsync($"/api/v1/orders/{orderId}/cancel", new { reason = "Đổi ý" });
        bCancelResp.StatusCode.Should().Be(HttpStatusCode.OK);

        using var db = _factory.CreateDbContext();
        var product = await db.Products.AsNoTracking().FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(10);
    }

    [Fact]
    public async Task ExpireUnpaidOrdersAsync_CancelsExpiredVietQrAndVnPay_Restocks_DecrementsVoucher_AndIsIdempotent()
    {
        var customerName = $"exp_{Guid.NewGuid():N}"[..14];
        await CreateTestCustomerAsync(_factory.Services, customerName);
        var (productId, wardId) = await SeedProductAsync(_factory.Services, unitPrice: 30_000m, salePrice: null, costPrice: 12_000m, stockQuantity: 10);
        var (voucherId, voucherCode) = await SeedVoucherAsync(_factory.Services, DiscountType.FixedAmount, value: 5_000m, minOrder: 0m, usageLimit: 5, usageLimitPerUser: 5);

        using var client = CreateCookieClient(_factory);
        await AuthTestHelper.LoginAsAsync(client, customerName, "Customer@123");

        var vietQrResp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Expired VietQR",
            recipientPhone = "0903333333",
            shippingAddress = "1 QR St",
            wardId,
            paymentMethod = "VietQR",
            voucherCode,
            items = new[] { new { productId, quantity = 2 } }
        });
        vietQrResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var qrDoc = await AuthTestHelper.ReadJsonAsync(vietQrResp);
        var qrOrderId = qrDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();
        var qrOrderCode = qrDoc.RootElement.GetProperty("data").GetProperty("orderCode").GetString()!;

        var vnpayResp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Expired VNPay",
            recipientPhone = "0904444444",
            shippingAddress = "2 VNP St",
            wardId,
            paymentMethod = "VNPay",
            items = new[] { new { productId, quantity = 1 } }
        });
        vnpayResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var vnpDoc = await AuthTestHelper.ReadJsonAsync(vnpayResp);
        var vnpOrderId = vnpDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();

        // Force expiration timestamps into the past
        using (var db = _factory.CreateDbContext())
        {
            var past = DateTime.UtcNow.AddMinutes(-5);
            await db.SalesOrders.Where(o => o.Id == qrOrderId || o.Id == vnpOrderId)
                .ExecuteUpdateAsync(s => s.SetProperty(o => o.PaymentExpiresAt, past));
        }

        int expiredCount;
        int secondRunCount;
        using (var scope = _factory.Services.CreateScope())
        {
            var svc = scope.ServiceProvider.GetRequiredService<ISalesOrderService>();
            expiredCount = await svc.ExpireUnpaidOrdersAsync(DateTime.UtcNow);
            secondRunCount = await svc.ExpireUnpaidOrdersAsync(DateTime.UtcNow);
        }

        expiredCount.Should().BeGreaterThanOrEqualTo(2);
        secondRunCount.Should().Be(0, "re-running expiration must not double-restock or double-cancel");

        using var verifyDb = _factory.CreateDbContext();
        var qrOrder = await verifyDb.SalesOrders.AsNoTracking().FirstAsync(o => o.Id == qrOrderId);
        var vnpOrder = await verifyDb.SalesOrders.AsNoTracking().FirstAsync(o => o.Id == vnpOrderId);
        qrOrder.OrderStatus.Should().Be(OrderStatus.Cancelled);
        vnpOrder.OrderStatus.Should().Be(OrderStatus.Cancelled);

        var product = await verifyDb.Products.AsNoTracking().FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(10);

        var voucher = await verifyDb.Vouchers.AsNoTracking().FirstAsync(v => v.Id == voucherId);
        voucher.UsedCount.Should().Be(0);

        var restockTx = await verifyDb.InventoryTransactions.AsNoTracking()
            .FirstAsync(t => t.ReferenceCode == qrOrderCode && t.Reason == InventoryReason.OrderCancelRestock);
        restockTx.ChangeQuantity.Should().Be(2);
    }

    [Fact]
    public async Task StatusTransitions_ConfirmPayment_AndAdminOnlyRefund_EnforceRulesAndRbac()
    {
        var customerName = $"adm_{Guid.NewGuid():N}"[..14];
        await CreateTestCustomerAsync(_factory.Services, customerName);
        var (productId, wardId) = await SeedProductAsync(_factory.Services, unitPrice: 60_000m, salePrice: null, costPrice: 30_000m, stockQuantity: 10);
        var (voucherId, voucherCode) = await SeedVoucherAsync(_factory.Services, DiscountType.FixedAmount, value: 10_000m, minOrder: 0m, usageLimit: 5, usageLimitPerUser: 5);

        using var customerClient = CreateCookieClient(_factory);
        using var cashierClient = CreateCookieClient(_factory);
        using var adminClient = CreateCookieClient(_factory);
        await AuthTestHelper.LoginAsAsync(customerClient, customerName, "Customer@123");
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");

        // 1. VietQR order -> confirm payment -> Cashier cannot refund (403) -> Admin refunds -> double refund (409)
        var qrResp = await customerClient.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Refund Test",
            recipientPhone = "0905555555",
            shippingAddress = "5 Refund St",
            wardId,
            paymentMethod = "VietQR",
            voucherCode,
            items = new[] { new { productId, quantity = 2 } }
        });
        qrResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var qrDoc = await AuthTestHelper.ReadJsonAsync(qrResp);
        var qrOrderId = qrDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();

        // Unpaid VietQR order CANNOT be advanced from Pending to Confirmed -> 400 BadRequest
        var advanceUnpaidResp = await cashierClient.PatchAsJsonAsync($"/api/v1/admin/orders/{qrOrderId}/status", new
        {
            status = "Confirmed"
        });
        advanceUnpaidResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Confirm payment as Cashier; verify CostPriceSnapshot is NOT leaked to Cashier
        var confirmResp = await cashierClient.PostAsJsonAsync($"/api/v1/admin/orders/{qrOrderId}/confirm-payment", new
        {
            transactionRef = "FT261225001"
        });
        confirmResp.StatusCode.Should().Be(HttpStatusCode.OK);
        var confirmRaw = await confirmResp.Content.ReadAsStringAsync();
        confirmRaw.Should().NotContain("costPriceSnapshot", "Cashier must never see cost price snapshot");
        using var confirmDoc = JsonDocument.Parse(confirmRaw);
        confirmDoc.RootElement.GetProperty("data").GetProperty("paymentStatus").GetString().Should().Be("Paid");
        confirmDoc.RootElement.GetProperty("data").GetProperty("paymentExpiresAt").ValueKind.Should().Be(JsonValueKind.Null);

        // After payment is confirmed, advancing from Pending to Confirmed succeeds -> 200 OK
        var advancePaidResp = await cashierClient.PatchAsJsonAsync($"/api/v1/admin/orders/{qrOrderId}/status", new
        {
            status = "Confirmed"
        });
        advancePaidResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // GET /orders/my and GET /admin/orders must never leak CostPriceSnapshot
        var myOrdersRaw = await (await customerClient.GetAsync("/api/v1/orders/my")).Content.ReadAsStringAsync();
        myOrdersRaw.Should().NotContain("costPriceSnapshot");
        var adminOrdersRaw = await (await cashierClient.GetAsync("/api/v1/admin/orders")).Content.ReadAsStringAsync();
        adminOrdersRaw.Should().NotContain("costPriceSnapshot");

        // Cashier tries to cancel a Paid order via PATCH /status -> 409 (must use Admin refund)
        var cancelPaidResp = await cashierClient.PatchAsJsonAsync($"/api/v1/admin/orders/{qrOrderId}/status", new
        {
            status = "Cancelled",
            cancelReason = "Thử hủy đơn đã thanh toán"
        });
        cancelPaidResp.StatusCode.Should().Be(HttpStatusCode.Conflict);

        // Cashier tries refund -> 403
        var cashierRefundResp = await cashierClient.PostAsJsonAsync($"/api/v1/admin/orders/{qrOrderId}/refund", new
        {
            reason = "Cashier thử hoàn tiền"
        });
        cashierRefundResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Admin tries refund with empty reason -> 400
        var emptyReasonRefund = await adminClient.PostAsJsonAsync($"/api/v1/admin/orders/{qrOrderId}/refund", new
        {
            reason = "   "
        });
        emptyReasonRefund.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Admin refunds -> 200 Refunded + Cancelled + restock + voucher decrement
        var adminRefundResp = await adminClient.PostAsJsonAsync($"/api/v1/admin/orders/{qrOrderId}/refund", new
        {
            reason = "Khách trả hàng nguyên vẹn"
        });
        adminRefundResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var refundDoc = await AuthTestHelper.ReadJsonAsync(adminRefundResp);
        refundDoc.RootElement.GetProperty("data").GetProperty("paymentStatus").GetString().Should().Be("Refunded");
        refundDoc.RootElement.GetProperty("data").GetProperty("orderStatus").GetString().Should().Be("Cancelled");

        // Second refund -> 409 Conflict (no double restock!)
        var secondRefundResp = await adminClient.PostAsJsonAsync($"/api/v1/admin/orders/{qrOrderId}/refund", new
        {
            reason = "Hoàn tiền lần 2"
        });
        secondRefundResp.StatusCode.Should().Be(HttpStatusCode.Conflict);

        using (var db = _factory.CreateDbContext())
        {
            (await db.Products.AsNoTracking().FirstAsync(p => p.Id == productId)).StockQuantity.Should().Be(10);
            (await db.Vouchers.AsNoTracking().FirstAsync(v => v.Id == voucherId)).UsedCount.Should().Be(0);
        }

        // 2. COD order full state machine Pending -> Confirmed -> Packing -> Shipping -> Completed (auto-marks Paid)
        var codResp = await customerClient.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "COD Flow",
            recipientPhone = "0906666666",
            shippingAddress = "6 COD St",
            wardId,
            paymentMethod = "COD",
            items = new[] { new { productId, quantity = 1 } }
        });
        codResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var codDoc = await AuthTestHelper.ReadJsonAsync(codResp);
        var codOrderId = codDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();

        // Invalid jump Pending -> Shipping -> 400
        var invalidJump = await cashierClient.PatchAsJsonAsync($"/api/v1/admin/orders/{codOrderId}/status", new { status = "Shipping" });
        invalidJump.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        foreach (var nextStatus in new[] { "Confirmed", "Packing", "Shipping", "Completed" })
        {
            var stepResp = await cashierClient.PatchAsJsonAsync($"/api/v1/admin/orders/{codOrderId}/status", new { status = nextStatus });
            stepResp.StatusCode.Should().Be(HttpStatusCode.OK, $"transition to {nextStatus} should succeed");
            if (nextStatus == "Completed")
            {
                using var stepDoc = await AuthTestHelper.ReadJsonAsync(stepResp);
                var data = stepDoc.RootElement.GetProperty("data");
                data.GetProperty("paymentStatus").GetString().Should().Be("Paid");
                data.GetProperty("paidAt").ValueKind.Should().Be(JsonValueKind.String);
                data.GetProperty("completedAt").ValueKind.Should().Be(JsonValueKind.String);
            }
        }
    }

    [Fact]
    public async Task CancelAndExpire_ConcurrentOnSameExpiredOrder_RestocksAndDecrementsVoucherExactlyOnce()
    {
        using var concurrentFactory = new ConcurrentSqliteFactory();
        var customerName = $"cx_{Guid.NewGuid():N}"[..14];
        await CreateTestCustomerAsync(concurrentFactory.Services, customerName);
        var (productId, wardId) = await SeedProductAsync(concurrentFactory.Services, unitPrice: 30_000m, salePrice: null, costPrice: 12_000m, stockQuantity: 10);
        var (voucherId, voucherCode) = await SeedVoucherAsync(concurrentFactory.Services, DiscountType.FixedAmount, value: 5_000m, minOrder: 0m, usageLimit: 5, usageLimitPerUser: 5);

        using var client = CreateCookieClient(concurrentFactory);
        await AuthTestHelper.LoginAsAsync(client, customerName, "Customer@123");

        var createResp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Race Cancel Expire",
            recipientPhone = "0907777777",
            shippingAddress = "7 Race St",
            wardId,
            paymentMethod = "VietQR",
            voucherCode,
            items = new[] { new { productId, quantity = 3 } }
        });
        createResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var doc = await AuthTestHelper.ReadJsonAsync(createResp);
        var orderId = doc.RootElement.GetProperty("data").GetProperty("id").GetInt32();
        var orderCode = doc.RootElement.GetProperty("data").GetProperty("orderCode").GetString()!;

        using (var db = concurrentFactory.CreateDbContext())
        {
            await db.SalesOrders.Where(o => o.Id == orderId)
                .ExecuteUpdateAsync(s => s.SetProperty(o => o.PaymentExpiresAt, DateTime.UtcNow.AddMinutes(-10)));
        }

        var cancelTask = client.PostAsJsonAsync($"/api/v1/orders/{orderId}/cancel", new { reason = "Khách hủy" });
        var expireTask = Task.Run(async () =>
        {
            using var scope = concurrentFactory.Services.CreateScope();
            var svc = scope.ServiceProvider.GetRequiredService<ISalesOrderService>();
            return await svc.ExpireUnpaidOrdersAsync(DateTime.UtcNow);
        });

        await Task.WhenAll(cancelTask, expireTask);
        (await cancelTask).StatusCode.Should().BeOneOf(HttpStatusCode.OK, HttpStatusCode.Conflict);

        using var verifyDb = concurrentFactory.CreateDbContext();
        var order = await verifyDb.SalesOrders.AsNoTracking().FirstAsync(o => o.Id == orderId);
        order.OrderStatus.Should().Be(OrderStatus.Cancelled);

        var product = await verifyDb.Products.AsNoTracking().FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(10, "concurrent cancel and expire must never double-restock");

        var voucher = await verifyDb.Vouchers.AsNoTracking().FirstAsync(v => v.Id == voucherId);
        voucher.UsedCount.Should().Be(0, "concurrent cancel and expire must never double-decrement voucher");

        var restockCount = await verifyDb.InventoryTransactions.AsNoTracking()
            .CountAsync(t => t.ReferenceCode == orderCode && t.Reason == InventoryReason.OrderCancelRestock);
        restockCount.Should().Be(1);
    }
}
