using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Primitives;
using ShopGiaiKhat.Api.Configurations;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.Data.Seed;
using ShopGiaiKhat.Api.Helpers;
using ShopGiaiKhat.Tests.Fixtures;

namespace ShopGiaiKhat.Tests.Payments;

public class PaymentAndPosTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public PaymentAndPosTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private sealed class MockDisabledFactory : WebApplicationFactory<Program>
    {
        private readonly SqliteConnection _connection;

        public MockDisabledFactory()
        {
            _connection = new SqliteConnection("DataSource=:memory:");
            _connection.Open();
        }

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
                    ["Vnpay:Enabled"] = "true",
                    ["Vnpay:UseMockGateway"] = "false",
                    ["Vnpay:TmnCode"] = "TESTTMN1",
                    ["Vnpay:HashSecret"] = "TestOnlyVnpayHashSecret_DoNotUseInProduction_0123456789",
                    ["Vnpay:BaseUrl"] = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                    ["Vnpay:ReturnUrl"] = "http://localhost/api/v1/payments/vnpay-return",
                    ["Vnpay:FrontendReturnUrl"] = "/orders"
                });
            });
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<AppDbContext>>();
                services.RemoveAll<AppDbContext>();
                services.AddDbContext<AppDbContext>(options => options.UseSqlite(_connection));

                using var scope = services.BuildServiceProvider().CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                db.Database.EnsureCreated();
                DbSeeder.SeedAsync(db).GetAwaiter().GetResult();
            });
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            if (disposing)
            {
                _connection.Dispose();
            }
        }
    }

    private static VnpayHelper CreateVnpayHelper() =>
        new(Options.Create(new VnpaySettings
        {
            TmnCode = "TESTTMN1",
            HashSecret = "TestOnlyVnpayHashSecret_DoNotUseInProduction_0123456789",
            BaseUrl = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
            ReturnUrl = "http://localhost/api/v1/payments/vnpay-return",
            FrontendReturnUrl = "/orders",
            UseMockGateway = true,
            Enabled = true
        }));

    private static QueryCollection ParseQueryString(string urlOrQuery)
    {
        var qIdx = urlOrQuery.IndexOf('?');
        var queryPart = qIdx >= 0 ? urlOrQuery[(qIdx + 1)..] : urlOrQuery;
        var dict = new Dictionary<string, StringValues>(StringComparer.Ordinal);
        foreach (var pair in queryPart.Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var eqIdx = pair.IndexOf('=');
            if (eqIdx <= 0)
            {
                continue;
            }

            var key = WebUtility.UrlDecode(pair[..eqIdx]);
            var val = WebUtility.UrlDecode(pair[(eqIdx + 1)..]);
            dict[key] = val;
        }

        return new QueryCollection(dict);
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
        int stockQuantity)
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
            Sku = $"PAY-{suffix}",
            Name = $"Nước thanh toán {suffix}",
            Slug = $"nuoc-thanh-toan-{suffix.ToLowerInvariant()}",
            UnitPrice = unitPrice,
            SalePrice = salePrice,
            CostPrice = costPrice,
            StockQuantity = stockQuantity,
            LowStockThreshold = 5,
            Status = ProductStatus.Active,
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
        decimal discountAmount,
        decimal minOrder = 0m,
        int usageLimit = 10)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var code = $"PAYV{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
        var voucher = new Voucher
        {
            Code = code,
            Name = "Voucher test thanh toán",
            DiscountType = DiscountType.FixedAmount,
            DiscountValue = discountAmount,
            MinOrderAmount = minOrder,
            UsageLimit = usageLimit,
            UsageLimitPerUser = 5,
            UsedCount = 0,
            StartAt = DateTime.UtcNow.AddDays(-1),
            EndAt = DateTime.UtcNow.AddDays(7),
            IsActive = true,
            IsDeleted = false,
            RowVersion = RandomNumberGenerator.GetBytes(8),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        db.Vouchers.Add(voucher);
        await db.SaveChangesAsync();
        return (voucher.Id, code);
    }

    private async Task<(int OrderId, string OrderCode, decimal TotalAmount)> CreateOnlineOrderAsync(
        HttpClient client,
        int productId,
        int wardId,
        int quantity,
        string paymentMethod,
        string? voucherCode = null)
    {
        var resp = await client.PostAsJsonAsync("/api/v1/orders/checkout", new
        {
            recipientName = "Nguyễn Văn Test",
            recipientPhone = "0901234567",
            shippingAddress = "12 Nguyễn Huệ",
            wardId,
            paymentMethod,
            voucherCode,
            items = new[] { new { productId, quantity } }
        });

        resp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var doc = await AuthTestHelper.ReadJsonAsync(resp);
        var data = doc.RootElement.GetProperty("data");
        return (
            data.GetProperty("id").GetInt32(),
            data.GetProperty("orderCode").GetString()!,
            data.GetProperty("totalAmount").GetDecimal());
    }

    [Fact]
    public void VnpayHelper_SignAndVerify_Succeeds_AndRejectsTampering()
    {
        var helper = CreateVnpayHelper();
        var order = new SalesOrder
        {
            OrderCode = "DH20261225-TEST01",
            TotalAmount = 125_000m,
            PaymentExpiresAt = DateTime.UtcNow.AddMinutes(15)
        };

        var url = helper.CreatePaymentUrl(order, "127.0.0.1", DateTime.UtcNow);
        url.Should().StartWith("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?");

        var query = ParseQueryString(url);
        helper.VerifySignature(query).Should().BeTrue();
        query["vnp_Amount"].ToString().Should().Be("12500000");

        // Lowercase hex signature must also verify cleanly
        var lowercaseDict = query.ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
        lowercaseDict["vnp_SecureHash"] = lowercaseDict["vnp_SecureHash"].ToString().ToLowerInvariant();
        helper.VerifySignature(new QueryCollection(lowercaseDict)).Should().BeTrue();

        // Tamper 1 character in vnp_Amount -> rejected
        var tamperedAmount = query.ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
        tamperedAmount["vnp_Amount"] = "12500001";
        helper.VerifySignature(new QueryCollection(tamperedAmount)).Should().BeFalse();

        // Tamper 1 character in vnp_OrderInfo -> rejected
        var tamperedInfo = query.ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
        tamperedInfo["vnp_OrderInfo"] = tamperedInfo["vnp_OrderInfo"].ToString().Replace("TEST01", "TEST02");
        helper.VerifySignature(new QueryCollection(tamperedInfo)).Should().BeFalse();

        // Missing or malformed hash -> rejected
        var missingHash = query.ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
        missingHash.Remove("vnp_SecureHash");
        helper.VerifySignature(new QueryCollection(missingHash)).Should().BeFalse();
    }

    [Fact]
    public async Task VietQr_Endpoint_ReturnsValidUrl_AndEnforcesOwnershipAndMethod()
    {
        var (productId, wardId) = await SeedProductAsync(_factory.Services, 50_000m, null, 30_000m, 20);
        await CreateTestCustomerAsync(_factory.Services, "vietqr_other_cust");

        using var ownerClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(ownerClient, "khach1", "Customer@123");
        var (_, qrOrderCode, qrTotal) = await CreateOnlineOrderAsync(ownerClient, productId, wardId, 2, "VietQR");
        var (_, codOrderCode, _) = await CreateOnlineOrderAsync(ownerClient, productId, wardId, 1, "COD");

        var qrResp = await ownerClient.GetAsync($"/api/v1/payments/vietqr/{qrOrderCode}");
        qrResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var doc = await AuthTestHelper.ReadJsonAsync(qrResp);
        var data = doc.RootElement.GetProperty("data");
        data.GetProperty("orderCode").GetString().Should().Be(qrOrderCode);
        data.GetProperty("amount").GetDecimal().Should().Be(qrTotal);
        var qrUrl = data.GetProperty("qrUrl").GetString()!;
        qrUrl.Should().StartWith("https://img.vietqr.io/image/970422-0123456789-compact2.png?");
        qrUrl.Should().Contain($"amount={decimal.ToInt64(qrTotal)}");
        qrUrl.Should().Contain($"addInfo={Uri.EscapeDataString(qrOrderCode)}");

        // COD order rejected
        var codResp = await ownerClient.GetAsync($"/api/v1/payments/vietqr/{codOrderCode}");
        codResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Other customer forbidden
        using var otherClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(otherClient, "vietqr_other_cust", "Customer@123");
        var forbidResp = await otherClient.GetAsync($"/api/v1/payments/vietqr/{qrOrderCode}");
        forbidResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Cashier allowed
        using var cashierClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");
        var cashierResp = await cashierClient.GetAsync($"/api/v1/payments/vietqr/{qrOrderCode}");
        cashierResp.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Vnpay_CreateMockSign_AndIdempotentIpn_MarksPaidOnce()
    {
        var (productId, wardId) = await SeedProductAsync(_factory.Services, 100_000m, null, 60_000m, 10);

        using var customerClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");
        var (orderId, orderCode, totalAmount) = await CreateOnlineOrderAsync(customerClient, productId, wardId, 2, "VNPay");

        var createResp = await customerClient.PostAsync($"/api/v1/payments/vnpay-create/{orderCode}", null);
        createResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var createDoc = await AuthTestHelper.ReadJsonAsync(createResp);
        createDoc.RootElement.GetProperty("data").GetProperty("isMock").GetBoolean().Should().BeTrue();
        createDoc.RootElement.GetProperty("data").GetProperty("paymentUrl").GetString()!
            .Should().Contain($"/payments/vnpay-mock?orderCode={Uri.EscapeDataString(orderCode)}");

        var signResp = await customerClient.PostAsJsonAsync("/api/v1/payments/vnpay-mock-sign", new
        {
            orderCode,
            success = true,
            transactionNo = "VNP12345678"
        });
        signResp.StatusCode.Should().Be(HttpStatusCode.OK);
        using var signDoc = await AuthTestHelper.ReadJsonAsync(signResp);
        var ipnUrl = signDoc.RootElement.GetProperty("data").GetProperty("ipnUrl").GetString()!;
        var callbackUrl = signDoc.RootElement.GetProperty("data").GetProperty("callbackUrl").GetString()!;

        // Public IPN call #1
        using var publicClient = _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        var ipn1 = await publicClient.GetAsync(ipnUrl);
        ipn1.StatusCode.Should().Be(HttpStatusCode.OK);
        using var ipn1Doc = await AuthTestHelper.ReadJsonAsync(ipn1);
        ipn1Doc.RootElement.GetProperty("rspCode").GetString().Should().Be("00");

        // Public IPN call #2 (idempotent)
        var ipn2 = await publicClient.GetAsync(ipnUrl);
        ipn2.StatusCode.Should().Be(HttpStatusCode.OK);
        using var ipn2Doc = await AuthTestHelper.ReadJsonAsync(ipn2);
        ipn2Doc.RootElement.GetProperty("rspCode").GetString().Should().Be("00");

        // Return redirects 302 to success page
        var retResp = await publicClient.GetAsync(callbackUrl);
        retResp.StatusCode.Should().Be(HttpStatusCode.Redirect);
        retResp.Headers.Location!.ToString().Should().Contain($"/orders/{orderCode}?payment=success");

        // Verify DB state: Paid, stock deducted only once (10 -> 8)
        using var db = _factory.CreateDbContext();
        var order = await db.SalesOrders.FirstAsync(o => o.Id == orderId);
        order.PaymentStatus.Should().Be(PaymentStatus.Paid);
        order.PaidAt.Should().NotBeNull();
        order.PaymentExpiresAt.Should().BeNull();
        order.PaymentTransactionRef.Should().Be("VNP12345678");
        order.TotalAmount.Should().Be(totalAmount);

        var product = await db.Products.FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(8);
    }

    [Fact]
    public async Task Vnpay_TamperedSignatureOrAmountMismatch_Returns400_AndLeavesPending()
    {
        var (productId, wardId) = await SeedProductAsync(_factory.Services, 80_000m, null, 45_000m, 10);

        using var customerClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");
        var (orderId, orderCode, totalAmount) = await CreateOnlineOrderAsync(customerClient, productId, wardId, 1, "VNPay");

        var signResp = await customerClient.PostAsJsonAsync("/api/v1/payments/vnpay-mock-sign", new
        {
            orderCode,
            success = true
        });
        using var signDoc = await AuthTestHelper.ReadJsonAsync(signResp);
        var ipnUrl = signDoc.RootElement.GetProperty("data").GetProperty("ipnUrl").GetString()!;

        // 1) Tamper 1 char of parameter without re-signing
        var tamperedUrl = ipnUrl.Replace("vnp_ResponseCode=00", "vnp_ResponseCode=01");
        using var publicClient = _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        var tamperIpnResp = await publicClient.GetAsync(tamperedUrl);
        tamperIpnResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var tamperReturnUrl = tamperedUrl.Replace("/vnpay-ipn?", "/vnpay-return?");
        var tamperReturnResp = await publicClient.GetAsync(tamperReturnUrl);
        tamperReturnResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // 2) Validly signed callback with wrong vnp_Amount
        var helper = CreateVnpayHelper();
        var badAmountQuery = helper.BuildSignedCallbackQuery(
            orderCode,
            totalAmount - 1_000m,
            "00",
            "00",
            "BADAMT001");
        var badAmountIpnResp = await publicClient.GetAsync($"/api/v1/payments/vnpay-ipn?{badAmountQuery}");
        badAmountIpnResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using var badAmountDoc = await AuthTestHelper.ReadJsonAsync(badAmountIpnResp);
        badAmountDoc.RootElement.GetProperty("rspCode").GetString().Should().Be("04");

        using var db = _factory.CreateDbContext();
        var order = await db.SalesOrders.FirstAsync(o => o.Id == orderId);
        order.PaymentStatus.Should().Be(PaymentStatus.Pending);
        order.OrderStatus.Should().Be(OrderStatus.Pending);
    }

    [Fact]
    public async Task Vnpay_MissingTransactionStatus_OrMissingTmnCode_Returns400_WithoutCancellingOrder()
    {
        var (productId, wardId) = await SeedProductAsync(_factory.Services, 90_000m, null, 50_000m, 10);

        using var customerClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");
        var (orderId, orderCode, totalAmount) = await CreateOnlineOrderAsync(customerClient, productId, wardId, 1, "VNPay");

        var helper = CreateVnpayHelper();
        var amountMinor = checked(decimal.ToInt64(decimal.Round(totalAmount, 0, MidpointRounding.AwayFromZero)) * 100L);

        string SignSorted(SortedDictionary<string, string> p)
        {
            var canonical = string.Join("&", p.Select(kv => $"{WebUtility.UrlEncode(kv.Key)}={WebUtility.UrlEncode(kv.Value)}"));
            var hash = helper.ComputeHmacSha512Hex(canonical);
            return $"{canonical}&vnp_SecureHash={hash}";
        }

        // Valid signature, missing vnp_TransactionStatus -> 400 (rspCode 99), order stays Pending
        var missingTxnStatusQuery = SignSorted(new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["vnp_Amount"] = amountMinor.ToString(),
            ["vnp_ResponseCode"] = "00",
            ["vnp_TmnCode"] = "TESTTMN1",
            ["vnp_TxnRef"] = orderCode
        });

        using var publicClient = _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        var respMissingStatus = await publicClient.GetAsync($"/api/v1/payments/vnpay-ipn?{missingTxnStatusQuery}");
        respMissingStatus.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using var statusDoc = await AuthTestHelper.ReadJsonAsync(respMissingStatus);
        statusDoc.RootElement.GetProperty("rspCode").GetString().Should().Be("99");

        // Valid signature, missing vnp_TmnCode -> 400 (rspCode 97), order stays Pending
        var missingTmnQuery = SignSorted(new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["vnp_Amount"] = amountMinor.ToString(),
            ["vnp_ResponseCode"] = "00",
            ["vnp_TransactionStatus"] = "00",
            ["vnp_TxnRef"] = orderCode
        });
        var respMissingTmn = await publicClient.GetAsync($"/api/v1/payments/vnpay-ipn?{missingTmnQuery}");
        respMissingTmn.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using var tmnDoc = await AuthTestHelper.ReadJsonAsync(respMissingTmn);
        tmnDoc.RootElement.GetProperty("rspCode").GetString().Should().Be("97");

        using var db = _factory.CreateDbContext();
        var order = await db.SalesOrders.FirstAsync(o => o.Id == orderId);
        order.PaymentStatus.Should().Be(PaymentStatus.Pending);
        order.OrderStatus.Should().Be(OrderStatus.Pending);

        var product = await db.Products.FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(9);
    }

    [Fact]
    public async Task Vnpay_FailedCallback_CancelsOrder_RestocksOnce_AndReleasesVoucher()
    {
        var (productId, wardId) = await SeedProductAsync(_factory.Services, 100_000m, null, 55_000m, 10);
        var (voucherId, voucherCode) = await SeedVoucherAsync(_factory.Services, 10_000m);

        using var customerClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");
        var (orderId, orderCode, _) = await CreateOnlineOrderAsync(customerClient, productId, wardId, 3, "VNPay", voucherCode);

        var signResp = await customerClient.PostAsJsonAsync("/api/v1/payments/vnpay-mock-sign", new
        {
            orderCode,
            success = false,
            transactionNo = "VNPFAIL01"
        });
        using var signDoc = await AuthTestHelper.ReadJsonAsync(signResp);
        var ipnUrl = signDoc.RootElement.GetProperty("data").GetProperty("ipnUrl").GetString()!;
        var callbackUrl = signDoc.RootElement.GetProperty("data").GetProperty("callbackUrl").GetString()!;

        using var publicClient = _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        var fail1 = await publicClient.GetAsync(ipnUrl);
        fail1.StatusCode.Should().Be(HttpStatusCode.OK);

        // Repeat failed callback -> must NOT double-restock or double-decrement voucher
        var fail2 = await publicClient.GetAsync(ipnUrl);
        fail2.StatusCode.Should().Be(HttpStatusCode.OK);

        // Return URL redirects to failed page
        var ret = await publicClient.GetAsync(callbackUrl);
        ret.StatusCode.Should().Be(HttpStatusCode.Redirect);
        ret.Headers.Location!.ToString().Should().Contain($"/orders/{orderCode}?payment=failed");

        // Late paid callback on cancelled order -> 409 Conflict, stays Cancelled
        var paidSign = await customerClient.PostAsJsonAsync("/api/v1/payments/vnpay-mock-sign", new
        {
            orderCode,
            success = true,
            transactionNo = "VNPLATE01"
        });
        using var paidSignDoc = await AuthTestHelper.ReadJsonAsync(paidSign);
        var latePaidUrl = paidSignDoc.RootElement.GetProperty("data").GetProperty("ipnUrl").GetString()!;
        var latePaidResp = await publicClient.GetAsync(latePaidUrl);
        latePaidResp.StatusCode.Should().Be(HttpStatusCode.Conflict);

        using var db = _factory.CreateDbContext();
        var order = await db.SalesOrders.FirstAsync(o => o.Id == orderId);
        order.PaymentStatus.Should().Be(PaymentStatus.Failed);
        order.OrderStatus.Should().Be(OrderStatus.Cancelled);

        var product = await db.Products.FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(10);

        var voucher = await db.Vouchers.FirstAsync(v => v.Id == voucherId);
        voucher.UsedCount.Should().Be(0);
    }

    [Fact]
    public async Task Vnpay_MockSign_Returns404_WhenMockGatewayDisabled()
    {
        using var disabledFactory = new MockDisabledFactory();
        using var cashierClient = disabledFactory.CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");

        var resp = await cashierClient.PostAsJsonAsync("/api/v1/payments/vnpay-mock-sign", new
        {
            orderCode = "DH20261225-NOPE",
            success = true
        });
        resp.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task PosCheckout_ValidatesCashAndMethod_CreatesCompletedOrder_AndHidesCostPrice()
    {
        var (productId, _) = await SeedProductAsync(_factory.Services, 50_000m, 40_000m, 25_000m, 15);
        var (_, voucherCode) = await SeedVoucherAsync(_factory.Services, 5_000m);

        // Customer forbidden
        using var customerClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");
        var custResp = await customerClient.PostAsJsonAsync("/api/v1/pos/checkout", new
        {
            paymentMethod = "Cash",
            cashReceived = 100_000m,
            items = new[] { new { productId, quantity = 1 } }
        });
        custResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        using var cashierClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");

        // COD rejected
        var codResp = await cashierClient.PostAsJsonAsync("/api/v1/pos/checkout", new
        {
            paymentMethod = "COD",
            items = new[] { new { productId, quantity = 1 } }
        });
        codResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Insufficient cash rejected (2 * 40k = 80k, received 70k)
        var lowCashResp = await cashierClient.PostAsJsonAsync("/api/v1/pos/checkout", new
        {
            paymentMethod = "Cash",
            cashReceived = 70_000m,
            items = new[] { new { productId, quantity = 2 } }
        });
        lowCashResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Valid Cash checkout with duplicate lines (1 + 2 = 3 * 40k - 5k = 115k, received 150k -> change 35k)
        var okResp = await cashierClient.PostAsJsonAsync("/api/v1/pos/checkout", new
        {
            paymentMethod = "Cash",
            cashReceived = 150_000m,
            voucherCode,
            items = new[]
            {
                new { productId, quantity = 1 },
                new { productId, quantity = 2 }
            }
        });
        okResp.StatusCode.Should().Be(HttpStatusCode.Created);
        var rawJson = await okResp.Content.ReadAsStringAsync();
        rawJson.Should().NotContainEquivalentOf("costPriceSnapshot");

        using var doc = JsonDocument.Parse(rawJson);
        var data = doc.RootElement.GetProperty("data");
        var orderId = data.GetProperty("id").GetInt32();
        data.GetProperty("channel").GetString().Should().Be("POS");
        data.GetProperty("orderStatus").GetString().Should().Be("Completed");
        data.GetProperty("paymentStatus").GetString().Should().Be("Paid");
        data.GetProperty("shippingFee").GetDecimal().Should().Be(0m);
        data.GetProperty("subtotal").GetDecimal().Should().Be(120_000m);
        data.GetProperty("discountAmount").GetDecimal().Should().Be(5_000m);
        data.GetProperty("totalAmount").GetDecimal().Should().Be(115_000m);
        data.GetProperty("cashReceived").GetDecimal().Should().Be(150_000m);
        data.GetProperty("changeAmount").GetDecimal().Should().Be(35_000m);
        data.GetProperty("paidAt").ValueKind.Should().NotBe(JsonValueKind.Null);
        data.GetProperty("completedAt").ValueKind.Should().NotBe(JsonValueKind.Null);

        using var db = _factory.CreateDbContext();
        var product = await db.Products.FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(12);

        var orderItem = await db.SalesOrderItems.FirstAsync(i => i.SalesOrderId == orderId);
        orderItem.CostPriceSnapshot.Should().Be(25_000m);
        orderItem.Quantity.Should().Be(3);

        var invTx = await db.InventoryTransactions
            .FirstOrDefaultAsync(t => t.ProductId == productId && t.Reason == InventoryReason.PosSale);
        invTx.Should().NotBeNull();
        invTx!.ChangeQuantity.Should().Be(-3);
    }

    [Fact]
    public async Task PosCheckout_VietQr_Succeeds_AndInsufficientStock_Returns409()
    {
        var (productId, _) = await SeedProductAsync(_factory.Services, 30_000m, null, 18_000m, 2);

        using var cashierClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");

        // Insufficient stock (request 3, stock is 2) -> 409 Conflict
        var conflictResp = await cashierClient.PostAsJsonAsync("/api/v1/pos/checkout", new
        {
            paymentMethod = "VietQR",
            items = new[] { new { productId, quantity = 3 } }
        });
        conflictResp.StatusCode.Should().Be(HttpStatusCode.Conflict);

        // Stock unchanged, now buy 2 via VietQR -> 201 Created
        var okResp = await cashierClient.PostAsJsonAsync("/api/v1/pos/checkout", new
        {
            paymentMethod = "VietQR",
            items = new[] { new { productId, quantity = 2 } }
        });
        okResp.StatusCode.Should().Be(HttpStatusCode.Created);
        using var doc = await AuthTestHelper.ReadJsonAsync(okResp);
        var data = doc.RootElement.GetProperty("data");
        data.GetProperty("channel").GetString().Should().Be("POS");
        data.GetProperty("paymentMethod").GetString().Should().Be("VietQR");
        data.GetProperty("paymentStatus").GetString().Should().Be("Paid");
        data.GetProperty("orderStatus").GetString().Should().Be("Completed");
        data.GetProperty("cashReceived").ValueKind.Should().Be(JsonValueKind.Null);
        data.GetProperty("changeAmount").ValueKind.Should().Be(JsonValueKind.Null);
        data.GetProperty("totalAmount").GetDecimal().Should().Be(60_000m);

        using var db = _factory.CreateDbContext();
        var product = await db.Products.FirstAsync(p => p.Id == productId);
        product.StockQuantity.Should().Be(0);
    }

    [Fact]
    public async Task InvoicePdf_ReturnsValidPdf_AndEnforcesRbac()
    {
        var (productId, wardId) = await SeedProductAsync(_factory.Services, 60_000m, null, 35_000m, 10);
        await CreateTestCustomerAsync(_factory.Services, "pdf_other_cust");

        using var ownerClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(ownerClient, "khach1", "Customer@123");
        var (orderId, orderCode, _) = await CreateOnlineOrderAsync(ownerClient, productId, wardId, 2, "COD");

        var ownerPdfResp = await ownerClient.GetAsync($"/api/v1/orders/{orderId}/invoice-pdf");
        ownerPdfResp.StatusCode.Should().Be(HttpStatusCode.OK);
        ownerPdfResp.Content.Headers.ContentType!.MediaType.Should().Be("application/pdf");
        ownerPdfResp.Content.Headers.ContentDisposition!.FileName.Should().Contain(orderCode);
        var bytes = await ownerPdfResp.Content.ReadAsByteArrayAsync();
        bytes.Length.Should().BeGreaterThan(1024);
        Encoding.ASCII.GetString(bytes, 0, 5).Should().Be("%PDF-");

        // Other customer forbidden
        using var otherClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(otherClient, "pdf_other_cust", "Customer@123");
        var forbidResp = await otherClient.GetAsync($"/api/v1/orders/{orderId}/invoice-pdf");
        forbidResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Cashier allowed
        using var cashierClient = _factory.CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");
        var cashierResp = await cashierClient.GetAsync($"/api/v1/orders/{orderId}/invoice-pdf");
        cashierResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // Non-existent order -> 404
        var notFoundResp = await cashierClient.GetAsync("/api/v1/orders/999999/invoice-pdf");
        notFoundResp.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
