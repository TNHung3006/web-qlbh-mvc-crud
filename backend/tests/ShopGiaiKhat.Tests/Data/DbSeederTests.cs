using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.Data.Seed;
using ShopGiaiKhat.Tests.Fixtures;

namespace ShopGiaiKhat.Tests.Data;

public class DbSeederTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public DbSeederTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task SeedAsync_PopulatesExpectedReferenceDataProductsUsersVouchersAndOrders()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        (await db.Provinces.CountAsync()).Should().BeGreaterThanOrEqualTo(10);
        (await db.Wards.CountAsync()).Should().BeGreaterThanOrEqualTo(35);
        (await db.Countries.CountAsync()).Should().BeGreaterThanOrEqualTo(7);
        (await db.Brands.CountAsync()).Should().BeGreaterThanOrEqualTo(7);
        (await db.ProductGroups.CountAsync()).Should().BeGreaterThanOrEqualTo(7);
        (await db.Categories.CountAsync()).Should().BeGreaterThanOrEqualTo(10);
        (await db.Units.CountAsync()).Should().BeGreaterThanOrEqualTo(7);
        (await db.Suppliers.CountAsync()).Should().BeGreaterThanOrEqualTo(3);

        var products = await db.Products.ToListAsync();
        products.Count.Should().BeGreaterThanOrEqualTo(12);
        products.Should().AllSatisfy(p =>
        {
            p.ImageUrl.Should().StartWith("/uploads/products/");
            p.UnitPrice.Should().BeGreaterThan(0);
            p.CostPrice.Should().BeGreaterThan(0);
            if (p.SalePrice.HasValue)
            {
                p.SalePrice.Value.Should().BeLessThan(p.UnitPrice);
            }
        });

        var users = await db.Users.ToListAsync();
        users.Count.Should().BeGreaterThanOrEqualTo(4);
        users.Select(u => u.Username).Should().Contain(["admin", "thungan1", "kho1", "khach1"]);
        users.Should().AllSatisfy(u =>
        {
            u.PasswordHash.Should().StartWith("$2");
            u.PasswordHash.Should().NotBe("Admin@123");
            u.PasswordHash.Should().NotBe("Staff@123");
            u.PasswordHash.Should().NotBe("Customer@123");
        });

        var admin = users.Single(u => u.Username == "admin");
        BCrypt.Net.BCrypt.Verify("Admin@123", admin.PasswordHash).Should().BeTrue();
        admin.Role.Should().Be(UserRole.Admin);

        var cashier = users.Single(u => u.Username == "thungan1");
        BCrypt.Net.BCrypt.Verify("Staff@123", cashier.PasswordHash).Should().BeTrue();
        cashier.Role.Should().Be(UserRole.Cashier);

        var warehouse = users.Single(u => u.Username == "kho1");
        BCrypt.Net.BCrypt.Verify("Staff@123", warehouse.PasswordHash).Should().BeTrue();
        warehouse.Role.Should().Be(UserRole.Warehouse);

        var customer = users.Single(u => u.Username == "khach1");
        BCrypt.Net.BCrypt.Verify("Customer@123", customer.PasswordHash).Should().BeTrue();
        customer.Role.Should().Be(UserRole.Customer);

        var vouchers = await db.Vouchers.ToListAsync();
        vouchers.Count.Should().BeGreaterThanOrEqualTo(3);
        vouchers.Select(v => v.Code).Should().Contain(["TET2026", "GIAM15K", "FREESHIP"]);

        var orders = await db.SalesOrders.Include(o => o.Items).ToListAsync();
        orders.Count.Should().BeGreaterThanOrEqualTo(15);
        orders.Should().Contain(o => o.Channel == SalesChannel.Online);
        orders.Should().Contain(o => o.Channel == SalesChannel.POS);
        orders.Should().Contain(o => o.OrderStatus == OrderStatus.Completed && o.CompletedAt != null);
        orders.Should().Contain(o => o.OrderStatus == OrderStatus.Pending || o.OrderStatus == OrderStatus.Shipping);
        orders.Should().AllSatisfy(o =>
        {
            o.Items.Should().NotBeEmpty();
            o.Items.Should().AllSatisfy(i => i.CostPriceSnapshot.Should().BeGreaterThan(0));
        });
    }

    [Fact]
    public async Task SeedAsync_WhenCalledTwice_IsIdempotent()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var before = (
            Provinces: await db.Provinces.CountAsync(),
            Wards: await db.Wards.CountAsync(),
            Countries: await db.Countries.CountAsync(),
            Brands: await db.Brands.CountAsync(),
            ProductGroups: await db.ProductGroups.CountAsync(),
            Categories: await db.Categories.CountAsync(),
            Units: await db.Units.CountAsync(),
            Products: await db.Products.IgnoreQueryFilters().CountAsync(),
            Users: await db.Users.IgnoreQueryFilters().CountAsync(),
            Suppliers: await db.Suppliers.IgnoreQueryFilters().CountAsync(),
            Vouchers: await db.Vouchers.IgnoreQueryFilters().CountAsync(),
            Orders: await db.SalesOrders.CountAsync(),
            OrderItems: await db.SalesOrderItems.CountAsync()
        );

        await DbSeeder.SeedAsync(db);

        var after = (
            Provinces: await db.Provinces.CountAsync(),
            Wards: await db.Wards.CountAsync(),
            Countries: await db.Countries.CountAsync(),
            Brands: await db.Brands.CountAsync(),
            ProductGroups: await db.ProductGroups.CountAsync(),
            Categories: await db.Categories.CountAsync(),
            Units: await db.Units.CountAsync(),
            Products: await db.Products.IgnoreQueryFilters().CountAsync(),
            Users: await db.Users.IgnoreQueryFilters().CountAsync(),
            Suppliers: await db.Suppliers.IgnoreQueryFilters().CountAsync(),
            Vouchers: await db.Vouchers.IgnoreQueryFilters().CountAsync(),
            Orders: await db.SalesOrders.CountAsync(),
            OrderItems: await db.SalesOrderItems.CountAsync()
        );

        after.Should().Be(before);
    }

    [Fact]
    public async Task Product_WhenSoftDeleted_IsHiddenFromDefaultQueriesButVisibleWithIgnoreQueryFilters()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var categoryId = await db.Categories.Select(c => c.Id).FirstAsync();
        var brandId = await db.Brands.Select(b => b.Id).FirstAsync();
        var unitId = await db.Units.Select(u => u.Id).FirstAsync();

        var product = new Product
        {
            Sku = "TEST-SOFTDEL-01",
            Name = "Sản phẩm kiểm thử xóa mềm",
            Slug = "san-pham-kiem-thu-xoa-mem",
            UnitPrice = 15000,
            CostPrice = 10000,
            StockQuantity = 5,
            LowStockThreshold = 20,
            Status = ProductStatus.Active,
            CategoryId = categoryId,
            BrandId = brandId,
            UnitId = unitId,
            IsDeleted = true,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        db.Products.Add(product);
        await db.SaveChangesAsync();

        var defaultQueryResult = await db.Products.FirstOrDefaultAsync(p => p.Sku == "TEST-SOFTDEL-01");
        defaultQueryResult.Should().BeNull();

        var unfilteredResult = await db.Products
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => p.Sku == "TEST-SOFTDEL-01");
        unfilteredResult.Should().NotBeNull();
        unfilteredResult!.IsDeleted.Should().BeTrue();
    }

    [Fact]
    public async Task Enums_ArePersistedAsStringsForCrossProviderSqlCompatibility()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        await using var command = db.Database.GetDbConnection().CreateCommand();
        command.CommandText = "SELECT Status FROM Products WHERE Sku = 'SGK-COCA-330' LIMIT 1";
        var rawStatus = (await command.ExecuteScalarAsync())?.ToString();

        rawStatus.Should().Be("Active");

        command.CommandText = "SELECT Role FROM Users WHERE Username = 'admin' LIMIT 1";
        var rawRole = (await command.ExecuteScalarAsync())?.ToString();

        rawRole.Should().Be("Admin");
    }

    [Fact]
    public void AllForeignKeys_UseRestrictDeleteBehavior()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var foreignKeys = db.Model.GetEntityTypes()
            .SelectMany(e => e.GetForeignKeys())
            .ToList();

        foreignKeys.Should().NotBeEmpty();
        foreignKeys.Should().AllSatisfy(fk =>
            fk.DeleteBehavior.Should().Be(DeleteBehavior.Restrict,
                $"FK {fk.PrincipalEntityType.ClrType.Name} -> {fk.DeclaringEntityType.ClrType.Name} must use Restrict"));
    }
}
