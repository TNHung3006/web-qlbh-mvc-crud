using System.Net;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Middleware;

namespace ShopGiaiKhat.Tests;

public class HealthEndpointTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public HealthEndpointTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task GetHealth_ReturnsOkWithStatusOk()
    {
        var client = _factory.CreateClient();

        var response = await client.GetAsync("/api/v1/health");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var content = await response.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(content);
        doc.RootElement.GetProperty("status").GetString().Should().Be("ok");
    }

    [Fact]
    public async Task Pipeline_WhenNotFoundExceptionThrown_GlobalExceptionMiddlewareReturnsRfc7807NotFound()
    {
        using var factory = _factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureTestServices(services =>
            {
                services.AddControllers()
                    .AddApplicationPart(typeof(TestExceptionController).Assembly);
            });
        });

        var client = factory.CreateClient();

        var response = await client.GetAsync("/api/v1/__test__/throw-not-found");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        response.Content.Headers.ContentType?.MediaType.Should().Be("application/problem+json");

        var content = await response.Content.ReadAsStringAsync();
        content.Should().NotContain("at ShopGiaiKhat");
        content.Should().NotContain("StackTrace");
        content.Should().NotContain("stackTrace");

        using var doc = JsonDocument.Parse(content);
        doc.RootElement.GetProperty("status").GetInt32().Should().Be(404);
        doc.RootElement.GetProperty("title").GetString().Should().NotBeNullOrWhiteSpace();
        doc.RootElement.GetProperty("detail").GetString().Should().Be("Không tìm thấy tài nguyên kiểm thử.");
        doc.RootElement.GetProperty("instance").GetString().Should().Be("/api/v1/__test__/throw-not-found");
    }

    [Fact]
    public async Task GlobalExceptionMiddleware_WhenNotFoundExceptionThrown_ReturnsRfc7807NotFoundWithoutStackTrace()
    {
        var context = CreateHttpContext("/api/v1/products/999");
        context.Response.Headers["Access-Control-Allow-Origin"] = "http://localhost:3000";
        context.Response.Headers["Content-Length"] = "123";
        RequestDelegate next = _ => throw new NotFoundException("Không tìm thấy sản phẩm có mã 999.");
        var middleware = new GlobalExceptionMiddleware(
            next,
            NullLogger<GlobalExceptionMiddleware>.Instance,
            new StubHostEnvironment(Environments.Production));

        await middleware.InvokeAsync(context);

        context.Response.StatusCode.Should().Be(StatusCodes.Status404NotFound);
        context.Response.ContentType.Should().StartWith("application/problem+json");
        context.Response.Headers["Access-Control-Allow-Origin"].ToString().Should().Be("http://localhost:3000");
        context.Response.Headers.ContainsKey("Content-Length").Should().BeFalse();

        var body = await ReadResponseBodyAsync(context);
        body.Should().NotContain("at ShopGiaiKhat");
        body.Should().NotContain("StackTrace");
        body.Should().NotContain("stackTrace");

        using var doc = JsonDocument.Parse(body);
        doc.RootElement.GetProperty("status").GetInt32().Should().Be(404);
        doc.RootElement.GetProperty("title").GetString().Should().NotBeNullOrWhiteSpace();
        doc.RootElement.GetProperty("detail").GetString().Should().Be("Không tìm thấy sản phẩm có mã 999.");
        doc.RootElement.GetProperty("type").GetString().Should().NotBeNullOrWhiteSpace();
        doc.RootElement.GetProperty("instance").GetString().Should().Be("/api/v1/products/999");
    }

    [Theory]
    [InlineData("conflict", StatusCodes.Status409Conflict)]
    [InlineData("business", StatusCodes.Status400BadRequest)]
    [InlineData("forbidden", StatusCodes.Status403Forbidden)]
    [InlineData("unauthorized", StatusCodes.Status401Unauthorized)]
    public async Task GlobalExceptionMiddleware_WhenDomainExceptionThrown_ReturnsExpectedStatusCode(
        string kind,
        int expectedStatusCode)
    {
        var context = CreateHttpContext("/api/v1/test");
        Exception ex = kind switch
        {
            "conflict" => new ConflictException("Dữ liệu đã tồn tại."),
            "business" => new BusinessRuleException("Số lượng tồn kho không đủ."),
            "forbidden" => new ForbiddenException("Bạn không có quyền thực hiện thao tác này."),
            "unauthorized" => new UnauthorizedAccessException("Token không hợp lệ hoặc đã hết hạn."),
            _ => throw new ArgumentOutOfRangeException(nameof(kind))
        };

        var middleware = new GlobalExceptionMiddleware(
            _ => throw ex,
            NullLogger<GlobalExceptionMiddleware>.Instance,
            new StubHostEnvironment(Environments.Production));

        await middleware.InvokeAsync(context);

        context.Response.StatusCode.Should().Be(expectedStatusCode);
        context.Response.ContentType.Should().StartWith("application/problem+json");

        var body = await ReadResponseBodyAsync(context);
        using var doc = JsonDocument.Parse(body);
        doc.RootElement.GetProperty("status").GetInt32().Should().Be(expectedStatusCode);
        doc.RootElement.GetProperty("detail").GetString().Should().Be(ex.Message);
    }

    [Fact]
    public async Task GlobalExceptionMiddleware_WhenUnhandledExceptionThrown_Returns500WithoutLeakingDetails()
    {
        var context = CreateHttpContext("/api/v1/boom");
        var middleware = new GlobalExceptionMiddleware(
            _ => throw new InvalidOperationException("Sensitive database password or SQL detail"),
            NullLogger<GlobalExceptionMiddleware>.Instance,
            new StubHostEnvironment(Environments.Production));

        await middleware.InvokeAsync(context);

        context.Response.StatusCode.Should().Be(StatusCodes.Status500InternalServerError);
        context.Response.ContentType.Should().StartWith("application/problem+json");

        var body = await ReadResponseBodyAsync(context);
        body.Should().NotContain("Sensitive database password");
        body.Should().NotContain("InvalidOperationException");
        body.Should().NotContain("stackTrace");

        using var doc = JsonDocument.Parse(body);
        doc.RootElement.GetProperty("status").GetInt32().Should().Be(500);
        doc.RootElement.GetProperty("detail").GetString().Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task GlobalExceptionMiddleware_WhenUnhandledExceptionInDevelopment_ReturnsExceptionMessageWithoutStackTrace()
    {
        var context = CreateHttpContext("/api/v1/dev-boom");
        var middleware = new GlobalExceptionMiddleware(
            _ => throw new InvalidOperationException("Chi tiết lỗi môi trường dev"),
            NullLogger<GlobalExceptionMiddleware>.Instance,
            new StubHostEnvironment(Environments.Development));

        await middleware.InvokeAsync(context);

        context.Response.StatusCode.Should().Be(StatusCodes.Status500InternalServerError);
        context.Response.ContentType.Should().StartWith("application/problem+json");

        var body = await ReadResponseBodyAsync(context);
        body.Should().NotContain("at ShopGiaiKhat");
        body.Should().NotContain("stackTrace");
        body.Should().NotContain("StackTrace");

        using var doc = JsonDocument.Parse(body);
        doc.RootElement.GetProperty("status").GetInt32().Should().Be(500);
        doc.RootElement.GetProperty("detail").GetString().Should().Be("Chi tiết lỗi môi trường dev");
    }

    private static DefaultHttpContext CreateHttpContext(string path)
    {
        var context = new DefaultHttpContext();
        context.Request.Path = path;
        context.Response.Body = new MemoryStream();
        return context;
    }

    private static async Task<string> ReadResponseBodyAsync(HttpContext context)
    {
        context.Response.Body.Seek(0, SeekOrigin.Begin);
        using var reader = new StreamReader(context.Response.Body);
        return await reader.ReadToEndAsync();
    }

    private sealed class StubHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "ShopGiaiKhat.Api";
        public string ContentRootPath { get; set; } = Directory.GetCurrentDirectory();
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } =
            new Microsoft.Extensions.FileProviders.NullFileProvider();
    }
}

[ApiController]
[Route("api/v1/__test__")]
public sealed class TestExceptionController : ControllerBase
{
    [HttpGet("throw-not-found")]
    public IActionResult ThrowNotFound()
    {
        throw new NotFoundException("Không tìm thấy tài nguyên kiểm thử.");
    }
}
