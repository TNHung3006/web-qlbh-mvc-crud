using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using QuestPDF.Infrastructure;
using ShopGiaiKhat.Api.Configurations;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Seed;
using ShopGiaiKhat.Api.Helpers;
using ShopGiaiKhat.Api.Middleware;
using ShopGiaiKhat.Api.Services.Auth;
using ShopGiaiKhat.Api.Services.Catalog;
using ShopGiaiKhat.Api.Services.Inventory;
using ShopGiaiKhat.Api.Services.Orders;
using ShopGiaiKhat.Api.Services.Payments;
using ShopGiaiKhat.Api.Services.Pos;
using ShopGiaiKhat.Api.Services.Reports;
using ShopGiaiKhat.Api.Services.Vouchers;

QuestPDF.Settings.License = LicenseType.Community;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(connectionString));

builder.Services.Configure<JwtSettings>(builder.Configuration.GetSection(JwtSettings.SectionName));
builder.Services.Configure<VietQrSettings>(builder.Configuration.GetSection(VietQrSettings.SectionName));
builder.Services.Configure<VnpaySettings>(builder.Configuration.GetSection(VnpaySettings.SectionName));

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services
    .AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtSettings>>((options, jwtOptions) =>
    {
        var jwtSettings = jwtOptions.Value;
        var hasValidJwtKey = !string.IsNullOrWhiteSpace(jwtSettings.SecretKey)
                             && Encoding.UTF8.GetByteCount(jwtSettings.SecretKey) >= 32;

        options.MapInboundClaims = true;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtSettings.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtSettings.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = hasValidJwtKey
                ? new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSettings.SecretKey))
                : null,
            IssuerSigningKeyResolver = hasValidJwtKey
                ? null
                : (_, _, _, _) => Array.Empty<SecurityKey>(),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30)
        };
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var authHeader = context.Request.Headers.Authorization.FirstOrDefault();
                if (string.IsNullOrWhiteSpace(authHeader) &&
                    context.Request.Cookies.TryGetValue(JwtSettings.AccessTokenCookieName, out var cookieToken) &&
                    !string.IsNullOrWhiteSpace(cookieToken))
                {
                    context.Token = cookieToken;
                }

                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod()
                .AllowCredentials();
        }
    });
});

builder.Services.AddSingleton<SafeFileStorage>();
builder.Services.AddSingleton<VietQrHelper>();
builder.Services.AddSingleton<VnpayHelper>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IProductService, ProductService>();
builder.Services.AddScoped<IVoucherService, VoucherService>();
builder.Services.AddScoped<ISalesOrderService, SalesOrderService>();
builder.Services.AddScoped<IPaymentService, PaymentService>();
builder.Services.AddScoped<IPosService, PosService>();
builder.Services.AddScoped<IPurchaseOrderService, PurchaseOrderService>();
builder.Services.AddScoped<IReportService, ReportService>();
if (!builder.Environment.IsEnvironment("Testing"))
{
    builder.Services.AddHostedService<OrderExpirationBackgroundService>();
}

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Nhập JWT access token (hoặc đăng nhập để dùng HttpOnly cookie)."
    });
    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

var resolvedJwtSettings = app.Services.GetRequiredService<IOptions<JwtSettings>>().Value;
var hasResolvedJwtKey = !string.IsNullOrWhiteSpace(resolvedJwtSettings.SecretKey)
                        && Encoding.UTF8.GetByteCount(resolvedJwtSettings.SecretKey) >= 32;
if (!hasResolvedJwtKey && !app.Environment.IsDevelopment() && !app.Environment.IsEnvironment("Testing"))
{
    throw new InvalidOperationException("Jwt:SecretKey phải được cấu hình với độ dài tối thiểu 32 bytes.");
}

if (!app.Environment.IsEnvironment("Testing") && !string.IsNullOrWhiteSpace(connectionString))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    await DbSeeder.SeedAsync(db);
}

app.UseCors();
app.UseMiddleware<GlobalExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseStaticFiles();

if (!app.Environment.IsDevelopment() && !app.Environment.IsEnvironment("Testing"))
{
    app.UseHttpsRedirection();
}

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();

public partial class Program
{
}
