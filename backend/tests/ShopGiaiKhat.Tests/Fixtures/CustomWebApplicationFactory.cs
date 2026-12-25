using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Seed;

namespace ShopGiaiKhat.Tests.Fixtures;

public class CustomWebApplicationFactory : WebApplicationFactory<Program>
{
    private readonly SqliteConnection _connection;

    public CustomWebApplicationFactory()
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
                ["Jwt:AccessTokenMinutes"] = "15",
                ["Jwt:RefreshTokenDays"] = "7",
                ["Cors:AllowedOrigins:0"] = "http://localhost:3000",
                ["VietQr:BankId"] = "970422",
                ["VietQr:AccountNo"] = "0123456789",
                ["VietQr:AccountName"] = "SHOP GIAI KHAT",
                ["VietQr:Template"] = "compact2",
                ["Vnpay:Enabled"] = "true",
                ["Vnpay:UseMockGateway"] = "true",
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

            services.AddDbContext<AppDbContext>(options =>
                options.UseSqlite(_connection));

            using var scope = services.BuildServiceProvider().CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Database.EnsureCreated();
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
            _connection.Dispose();
        }
    }
}
