using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using FluentAssertions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Vouchers;
using ShopGiaiKhat.Api.Services.Vouchers;
using ShopGiaiKhat.Tests.Fixtures;

namespace ShopGiaiKhat.Tests.Vouchers;

public class VoucherServiceTests
{
    private static (SqliteConnection Connection, AppDbContext Db) CreateIsolatedDb()
    {
        var connection = new SqliteConnection("DataSource=:memory:");
        connection.Open();

        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options;

        var db = new AppDbContext(options);
        db.Database.EnsureCreated();
        return (connection, db);
    }

    private static Voucher BuildVoucher(
        string code = "TEST10",
        string name = "Mã test",
        DiscountType type = DiscountType.Percentage,
        decimal value = 10m,
        decimal? maxDiscount = null,
        decimal minOrder = 0m,
        int? usageLimit = null,
        int? usageLimitPerUser = 1,
        int usedCount = 0,
        DateTime? startAt = null,
        DateTime? endAt = null,
        bool isActive = true,
        bool isDeleted = false)
    {
        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        return new Voucher
        {
            Code = code,
            Name = name,
            DiscountType = type,
            DiscountValue = value,
            MaxDiscountAmount = maxDiscount,
            MinOrderAmount = minOrder,
            UsageLimit = usageLimit,
            UsageLimitPerUser = usageLimitPerUser,
            UsedCount = usedCount,
            StartAt = startAt ?? now.AddDays(-5),
            EndAt = endAt ?? now.AddDays(5),
            IsActive = isActive,
            IsDeleted = isDeleted,
            RowVersion = RandomNumberGenerator.GetBytes(8),
            CreatedAt = now.AddDays(-5),
            UpdatedAt = now.AddDays(-5)
        };
    }

    private static User BuildUser(string username, UserRole role = UserRole.Customer) =>
        new()
        {
            Username = username,
            PasswordHash = "hash",
            FullName = $"User {username}",
            Phone = "0900000001",
            Email = $"{username}@example.com",
            Role = role,
            IsActive = true,
            IsDeleted = false,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

    private static SalesOrder BuildOrder(
        string orderCode,
        int? customerId,
        int? voucherId,
        OrderStatus status,
        decimal subtotal = 200000m,
        decimal discount = 20000m) =>
        new()
        {
            OrderCode = orderCode,
            Channel = SalesChannel.Online,
            CustomerId = customerId,
            RecipientName = "Khách hàng",
            RecipientPhone = "0901234567",
            Subtotal = subtotal,
            DiscountAmount = discount,
            ShippingFee = 0m,
            TotalAmount = Math.Max(0m, subtotal - discount),
            VoucherId = voucherId,
            PaymentMethod = PaymentMethod.COD,
            PaymentStatus = PaymentStatus.Pending,
            OrderStatus = status,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

    [Fact]
    public async Task ValidateAndCalculate_PercentageWithoutCap_FloorsToVndInteger()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        db.Vouchers.Add(BuildVoucher(code: "FLOOR10", type: DiscountType.Percentage, value: 10m, maxDiscount: null));
        await db.SaveChangesAsync();

        var service = new VoucherService(db);
        var result = await service.ValidateAndCalculateAsync("  floor10  ", 155555m, null, now);

        result.Voucher.Code.Should().Be("FLOOR10");
        result.DiscountAmount.Should().Be(15555m);
    }

    [Fact]
    public async Task ValidateAndCalculate_PercentageWithMaxDiscountCap_CapsDiscount()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        db.Vouchers.Add(BuildVoucher(code: "CAP50K", type: DiscountType.Percentage, value: 20m, maxDiscount: 50000m));
        await db.SaveChangesAsync();

        var service = new VoucherService(db);

        var capped = await service.ValidateAndCalculateAsync("CAP50K", 500000m, null, now);
        capped.DiscountAmount.Should().Be(50000m);

        var uncapped = await service.ValidateAndCalculateAsync("CAP50K", 100000m, null, now);
        uncapped.DiscountAmount.Should().Be(20000m);
    }

    [Fact]
    public async Task ValidateAndCalculate_FixedAmountExceedingSubtotal_ClampsToSubtotal()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        db.Vouchers.Add(BuildVoucher(code: "BIG50K", type: DiscountType.FixedAmount, value: 50000m, minOrder: 0m));
        await db.SaveChangesAsync();

        var service = new VoucherService(db);
        var result = await service.ValidateAndCalculateAsync("BIG50K", 30000m, null, now);

        result.DiscountAmount.Should().Be(30000m);
    }

    [Fact]
    public async Task ValidateAndCalculate_FixedAmountNormal_ReturnsDiscountValue()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        db.Vouchers.Add(BuildVoucher(code: "FIX15K", type: DiscountType.FixedAmount, value: 15000m, minOrder: 100000m));
        await db.SaveChangesAsync();

        var service = new VoucherService(db);
        var result = await service.ValidateAndCalculateAsync("fix15k", 100000m, null, now);

        result.DiscountAmount.Should().Be(15000m);
    }

    [Fact]
    public async Task ValidateAndCalculate_BelowMinOrderAmount_ThrowsBusinessRuleException()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        db.Vouchers.Add(BuildVoucher(code: "MIN150K", type: DiscountType.FixedAmount, value: 20000m, minOrder: 150000m));
        await db.SaveChangesAsync();

        var service = new VoucherService(db);
        var act = () => service.ValidateAndCalculateAsync("MIN150K", 149999m, null, now);

        await act.Should().ThrowAsync<BusinessRuleException>()
            .WithMessage("*tối thiểu*");
    }

    [Fact]
    public async Task ValidateAndCalculate_ExpiredOrNotStartedOrInactiveOrDeleted_ThrowsBusinessRuleException()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        db.Vouchers.AddRange(
            BuildVoucher(code: "EXPIRED", startAt: now.AddDays(-10), endAt: now.AddMinutes(-1)),
            BuildVoucher(code: "FUTURE", startAt: now.AddMinutes(1), endAt: now.AddDays(10)),
            BuildVoucher(code: "INACTIVE", isActive: false),
            BuildVoucher(code: "DELETED", isDeleted: true)
        );
        await db.SaveChangesAsync();

        var service = new VoucherService(db);

        await FluentActions.Awaiting(() => service.ValidateAndCalculateAsync("EXPIRED", 200000m, null, now))
            .Should().ThrowAsync<BusinessRuleException>().WithMessage("*hết hạn*");

        await FluentActions.Awaiting(() => service.ValidateAndCalculateAsync("FUTURE", 200000m, null, now))
            .Should().ThrowAsync<BusinessRuleException>().WithMessage("*chưa đến*");

        await FluentActions.Awaiting(() => service.ValidateAndCalculateAsync("INACTIVE", 200000m, null, now))
            .Should().ThrowAsync<BusinessRuleException>().WithMessage("*tạm ngưng*");

        await FluentActions.Awaiting(() => service.ValidateAndCalculateAsync("DELETED", 200000m, null, now))
            .Should().ThrowAsync<BusinessRuleException>().WithMessage("*không tồn tại*");

        await FluentActions.Awaiting(() => service.ValidateAndCalculateAsync("UNKNOWN", 200000m, null, now))
            .Should().ThrowAsync<BusinessRuleException>().WithMessage("*không tồn tại*");
    }

    [Fact]
    public async Task ValidateAndCalculate_GlobalUsageLimitExhausted_ThrowsBusinessRuleException()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        db.Vouchers.Add(BuildVoucher(code: "LIMIT5", usageLimit: 5, usedCount: 5));
        await db.SaveChangesAsync();

        var service = new VoucherService(db);
        var act = () => service.ValidateAndCalculateAsync("LIMIT5", 200000m, null, now);

        await act.Should().ThrowAsync<BusinessRuleException>()
            .WithMessage("*hết lượt*");
    }

    [Fact]
    public async Task ValidateAndCalculate_UsageLimitPerUser_CountsOnlyNonCancelledOrders()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        var user = BuildUser("cust_limit");
        var otherUser = BuildUser("cust_other");
        var voucher = BuildVoucher(code: "ONCE", usageLimitPerUser: 1);

        db.Users.AddRange(user, otherUser);
        db.Vouchers.Add(voucher);
        await db.SaveChangesAsync();

        // Cancelled order should NOT count toward user's usage
        db.SalesOrders.Add(BuildOrder("DH-CANCEL-1", user.Id, voucher.Id, OrderStatus.Cancelled));
        await db.SaveChangesAsync();

        var service = new VoucherService(db);
        var allowed = await service.ValidateAndCalculateAsync("ONCE", 200000m, user.Id, now);
        allowed.DiscountAmount.Should().Be(20000m);

        // Add a non-cancelled order for this user -> now limit reached
        db.SalesOrders.Add(BuildOrder("DH-PENDING-1", user.Id, voucher.Id, OrderStatus.Pending));
        await db.SaveChangesAsync();

        var act = () => service.ValidateAndCalculateAsync("ONCE", 200000m, user.Id, now);
        await act.Should().ThrowAsync<BusinessRuleException>()
            .WithMessage("*số lượt*");

        // Another user can still use it
        var otherAllowed = await service.ValidateAndCalculateAsync("ONCE", 200000m, otherUser.Id, now);
        otherAllowed.DiscountAmount.Should().Be(20000m);
    }

    [Fact]
    public async Task AdminCrud_NormalizesCode_RejectsDuplicateAcrossDeleted_AndSoftDeletesUsedVoucher()
    {
        var (conn, db) = CreateIsolatedDb();
        await using var _ = conn;
        await using var __ = db;

        var now = new DateTime(2026, 12, 25, 8, 0, 0, DateTimeKind.Utc);
        var service = new VoucherService(db);

        // Invalid fields
        await FluentActions.Awaiting(() => service.CreateAsync(new CreateVoucherRequest
        {
            Code = "BADDATE",
            Name = "Sai ngày",
            DiscountType = DiscountType.FixedAmount,
            DiscountValue = 10000m,
            StartAt = now,
            EndAt = now
        })).Should().ThrowAsync<BusinessRuleException>();

        await FluentActions.Awaiting(() => service.CreateAsync(new CreateVoucherRequest
        {
            Code = "BADPCT",
            Name = "Sai %",
            DiscountType = DiscountType.Percentage,
            DiscountValue = 101m,
            StartAt = now,
            EndAt = now.AddDays(5)
        })).Should().ThrowAsync<BusinessRuleException>();

        await FluentActions.Awaiting(() => service.CreateAsync(new CreateVoucherRequest
        {
            Code = "BADZERO",
            Name = "Sai giá trị",
            DiscountType = DiscountType.FixedAmount,
            DiscountValue = 0m,
            StartAt = now,
            EndAt = now.AddDays(5)
        })).Should().ThrowAsync<BusinessRuleException>();

        // Create
        var created = await service.CreateAsync(new CreateVoucherRequest
        {
            Code = "  xmas26  ",
            Name = "Ưu đãi Giáng Sinh",
            DiscountType = DiscountType.Percentage,
            DiscountValue = 15m,
            MaxDiscountAmount = 30000m,
            MinOrderAmount = 100000m,
            UsageLimit = 50,
            UsageLimitPerUser = 2,
            StartAt = now.AddDays(-1),
            EndAt = now.AddDays(7),
            IsActive = true
        });
        created.Code.Should().Be("XMAS26");

        // Attach to an order
        var user = BuildUser("cust_used");
        db.Users.Add(user);
        await db.SaveChangesAsync();
        db.SalesOrders.Add(BuildOrder("DH-USED-1", user.Id, created.Id, OrderStatus.Completed));
        await db.SaveChangesAsync();

        // Update
        var updated = await service.UpdateAsync(created.Id, new UpdateVoucherRequest
        {
            Code = "xmas26",
            Name = "Ưu đãi Giáng Sinh Mới",
            DiscountType = DiscountType.FixedAmount,
            DiscountValue = 25000m,
            MaxDiscountAmount = 99999m,
            MinOrderAmount = 120000m,
            UsageLimit = 100,
            UsageLimitPerUser = 1,
            StartAt = now.AddDays(-1),
            EndAt = now.AddDays(10),
            IsActive = true
        });
        updated.Name.Should().Be("Ưu đãi Giáng Sinh Mới");
        updated.MaxDiscountAmount.Should().BeNull();

        // Toggle
        var toggled = await service.ToggleActiveAsync(created.Id);
        toggled.IsActive.Should().BeFalse();

        // Soft delete voucher already referenced by a SalesOrder
        await service.DeleteAsync(created.Id);

        var activeList = await service.GetActiveVouchersAsync(now);
        activeList.Should().NotContain(v => v.Code == "XMAS26");

        // Creating same code as soft-deleted voucher must still throw ConflictException
        var dupAct = () => service.CreateAsync(new CreateVoucherRequest
        {
            Code = "XMAS26",
            Name = "Trùng mã đã xóa",
            DiscountType = DiscountType.FixedAmount,
            DiscountValue = 10000m,
            StartAt = now,
            EndAt = now.AddDays(3)
        });
        await dupAct.Should().ThrowAsync<ConflictException>();

        // Verify persisted with IsDeleted = true and order still points to it
        var persisted = await db.Vouchers.IgnoreQueryFilters().FirstAsync(v => v.Id == created.Id);
        persisted.IsDeleted.Should().BeTrue();
        persisted.IsActive.Should().BeFalse();
    }
}

public class VouchersControllerTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public VouchersControllerTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private HttpClient CreateClient() =>
        _factory.CreateClient(new()
        {
            AllowAutoRedirect = false,
            HandleCookies = true
        });

    [Fact]
    public async Task ActiveAndPreview_PublicAndCashier_WorkCorrectly()
    {
        using var db = _factory.CreateDbContext();
        var now = DateTime.UtcNow;

        var expiredCode = "EXPH" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant();
        var exhaustedCode = "EXHH" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant();
        var inactiveCode = "INAH" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant();
        var deletedCode = "DELH" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant();
        var validCode = "OKH" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant();

        db.Vouchers.AddRange(
            new Voucher
            {
                Code = expiredCode, Name = "Hết hạn", DiscountType = DiscountType.FixedAmount,
                DiscountValue = 10000m, StartAt = now.AddDays(-10), EndAt = now.AddDays(-1),
                IsActive = true, IsDeleted = false, RowVersion = RandomNumberGenerator.GetBytes(8)
            },
            new Voucher
            {
                Code = exhaustedCode, Name = "Hết lượt", DiscountType = DiscountType.FixedAmount,
                DiscountValue = 10000m, UsageLimit = 2, UsedCount = 2,
                StartAt = now.AddDays(-1), EndAt = now.AddDays(5),
                IsActive = true, IsDeleted = false, RowVersion = RandomNumberGenerator.GetBytes(8)
            },
            new Voucher
            {
                Code = inactiveCode, Name = "Tạm ngưng", DiscountType = DiscountType.FixedAmount,
                DiscountValue = 10000m, StartAt = now.AddDays(-1), EndAt = now.AddDays(5),
                IsActive = false, IsDeleted = false, RowVersion = RandomNumberGenerator.GetBytes(8)
            },
            new Voucher
            {
                Code = deletedCode, Name = "Đã xóa", DiscountType = DiscountType.FixedAmount,
                DiscountValue = 10000m, StartAt = now.AddDays(-1), EndAt = now.AddDays(5),
                IsActive = true, IsDeleted = true, RowVersion = RandomNumberGenerator.GetBytes(8)
            },
            new Voucher
            {
                Code = validCode, Name = "Hợp lệ", DiscountType = DiscountType.Percentage,
                DiscountValue = 20m, MaxDiscountAmount = 30000m, MinOrderAmount = 50000m,
                UsageLimit = 10, UsageLimitPerUser = 1, UsedCount = 0,
                StartAt = now.AddDays(-1), EndAt = now.AddDays(5),
                IsActive = true, IsDeleted = false, RowVersion = RandomNumberGenerator.GetBytes(8)
            });
        await db.SaveChangesAsync();

        // Public GET active
        using var publicClient = CreateClient();
        var activeRes = await publicClient.GetAsync("/api/v1/vouchers/active");
        activeRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var activeDoc = await AuthTestHelper.ReadJsonAsync(activeRes);
        var codes = activeDoc.RootElement.GetProperty("data").EnumerateArray()
            .Select(x => x.GetProperty("code").GetString())
            .ToList();

        codes.Should().Contain(validCode);
        codes.Should().NotContain(expiredCode);
        codes.Should().NotContain(exhaustedCode);
        codes.Should().NotContain(inactiveCode);
        codes.Should().NotContain(deletedCode);

        // Public POST preview valid
        var previewRes = await publicClient.PostAsJsonAsync("/api/v1/vouchers/preview", new
        {
            code = validCode.ToLowerInvariant(),
            subtotal = 200000m
        });
        previewRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var previewDoc = await AuthTestHelper.ReadJsonAsync(previewRes);
        previewDoc.RootElement.GetProperty("data").GetProperty("discountAmount").GetDecimal().Should().Be(30000m);
        previewDoc.RootElement.GetProperty("data").GetProperty("finalSubtotal").GetDecimal().Should().Be(170000m);

        // Public POST preview below min order -> 400 ProblemDetails
        var badPreview = await publicClient.PostAsJsonAsync("/api/v1/vouchers/preview", new
        {
            code = validCode,
            subtotal = 40000m
        });
        badPreview.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using var badDoc = await AuthTestHelper.ReadJsonAsync(badPreview);
        badDoc.RootElement.GetProperty("detail").GetString().Should().Contain("tối thiểu");

        // Cashier can read active vouchers and preview for POS
        using var cashierClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");
        (await cashierClient.GetAsync("/api/v1/vouchers/active")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await cashierClient.PostAsJsonAsync("/api/v1/vouchers/preview", new
        {
            code = validCode,
            subtotal = 100000m
        })).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Preview_AsAuthenticatedCustomer_EnforcesUsageLimitPerUser()
    {
        using var db = _factory.CreateDbContext();
        var now = DateTime.UtcNow;
        var customer = await db.Users.FirstAsync(u => u.Username == "khach1");

        var code = "PERUSR" + Guid.NewGuid().ToString("N")[..5].ToUpperInvariant();
        var voucher = new Voucher
        {
            Code = code, Name = "1 lần/khách", DiscountType = DiscountType.FixedAmount,
            DiscountValue = 15000m, MinOrderAmount = 50000m, UsageLimitPerUser = 1,
            StartAt = now.AddDays(-1), EndAt = now.AddDays(5),
            IsActive = true, IsDeleted = false, RowVersion = RandomNumberGenerator.GetBytes(8)
        };
        db.Vouchers.Add(voucher);
        await db.SaveChangesAsync();

        db.SalesOrders.Add(new SalesOrder
        {
            OrderCode = "DH-PERUSR-" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant(),
            Channel = SalesChannel.Online,
            CustomerId = customer.Id,
            RecipientName = customer.FullName,
            RecipientPhone = customer.Phone,
            Subtotal = 100000m,
            DiscountAmount = 15000m,
            TotalAmount = 85000m,
            VoucherId = voucher.Id,
            PaymentMethod = PaymentMethod.COD,
            PaymentStatus = PaymentStatus.Pending,
            OrderStatus = OrderStatus.Pending,
            CreatedAt = now,
            UpdatedAt = now
        });
        await db.SaveChangesAsync();

        using var customerClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");

        var res = await customerClient.PostAsJsonAsync("/api/v1/vouchers/preview", new
        {
            code,
            subtotal = 100000m
        });
        res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using var doc = await AuthTestHelper.ReadJsonAsync(res);
        doc.RootElement.GetProperty("detail").GetString().Should().Contain("số lượt");
    }

    [Fact]
    public async Task AdminVouchers_EnforcesAdminOnlyRbac_AndSupportsFullCrud()
    {
        using var anonClient = CreateClient();
        (await anonClient.GetAsync("/api/v1/admin/vouchers")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        using var customerClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");
        (await customerClient.GetAsync("/api/v1/admin/vouchers")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        using var cashierClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");
        (await cashierClient.GetAsync("/api/v1/admin/vouchers")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        using var warehouseClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(warehouseClient, "kho1", "Staff@123");
        (await warehouseClient.GetAsync("/api/v1/admin/vouchers")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        using var adminClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");

        var now = DateTime.UtcNow;
        var code = "ADM" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant();

        // Create
        var createRes = await adminClient.PostAsJsonAsync("/api/v1/admin/vouchers", new
        {
            code = code.ToLowerInvariant(),
            name = "Voucher Admin Test",
            discountType = "Percentage",
            discountValue = 10,
            maxDiscountAmount = 25000,
            minOrderAmount = 100000,
            usageLimit = 50,
            usageLimitPerUser = 2,
            startAt = now.AddDays(-1),
            endAt = now.AddDays(10),
            isActive = true
        });
        createRes.StatusCode.Should().Be(HttpStatusCode.Created);
        using var createDoc = await AuthTestHelper.ReadJsonAsync(createRes);
        var createdId = createDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();
        createDoc.RootElement.GetProperty("data").GetProperty("code").GetString().Should().Be(code);

        // Duplicate create -> 409
        var dupRes = await adminClient.PostAsJsonAsync("/api/v1/admin/vouchers", new
        {
            code,
            name = "Trùng",
            discountType = "FixedAmount",
            discountValue = 5000,
            minOrderAmount = 0,
            startAt = now.AddDays(-1),
            endAt = now.AddDays(5),
            isActive = true
        });
        dupRes.StatusCode.Should().Be(HttpStatusCode.Conflict);

        // Search list
        var listRes = await adminClient.GetAsync($"/api/v1/admin/vouchers?search={code}&isActive=true&page=1&pageSize=10");
        listRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var listDoc = await AuthTestHelper.ReadJsonAsync(listRes);
        listDoc.RootElement.GetProperty("data").GetProperty("totalCount").GetInt32().Should().Be(1);

        // Update
        var updateRes = await adminClient.PutAsJsonAsync($"/api/v1/admin/vouchers/{createdId}", new
        {
            code,
            name = "Voucher Admin Updated",
            discountType = "FixedAmount",
            discountValue = 20000,
            minOrderAmount = 80000,
            usageLimit = 100,
            usageLimitPerUser = 3,
            startAt = now.AddDays(-1),
            endAt = now.AddDays(14),
            isActive = true
        });
        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // Toggle
        var toggleRes = await adminClient.PatchAsync($"/api/v1/admin/vouchers/{createdId}/toggle", null);
        toggleRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var toggleDoc = await AuthTestHelper.ReadJsonAsync(toggleRes);
        toggleDoc.RootElement.GetProperty("data").GetProperty("isActive").GetBoolean().Should().BeFalse();

        // Mark voucher as used in an order, then DELETE -> 204 (soft delete, no 500 error)
        using (var db = _factory.CreateDbContext())
        {
            db.SalesOrders.Add(new SalesOrder
            {
                OrderCode = "DH-ADMDEL-" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant(),
                Channel = SalesChannel.POS,
                RecipientName = "Khách lẻ",
                RecipientPhone = "0000000000",
                Subtotal = 100000m,
                DiscountAmount = 20000m,
                TotalAmount = 80000m,
                VoucherId = createdId,
                PaymentMethod = PaymentMethod.Cash,
                PaymentStatus = PaymentStatus.Paid,
                OrderStatus = OrderStatus.Completed,
                CreatedAt = now,
                UpdatedAt = now
            });
            await db.SaveChangesAsync();
        }

        var delRes = await adminClient.DeleteAsync($"/api/v1/admin/vouchers/{createdId}");
        delRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Confirm excluded from normal list
        var afterDelList = await adminClient.GetAsync($"/api/v1/admin/vouchers?search={code}");
        afterDelList.StatusCode.Should().Be(HttpStatusCode.OK);
        using var afterDelDoc = await AuthTestHelper.ReadJsonAsync(afterDelList);
        afterDelDoc.RootElement.GetProperty("data").GetProperty("totalCount").GetInt32().Should().Be(0);
    }
}
