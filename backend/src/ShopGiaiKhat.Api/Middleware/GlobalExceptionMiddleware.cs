using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using ShopGiaiKhat.Api.Common;

namespace ShopGiaiKhat.Api.Middleware;

public class GlobalExceptionMiddleware
{
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly RequestDelegate _next;
    private readonly ILogger<GlobalExceptionMiddleware> _logger;
    private readonly IHostEnvironment _environment;

    public GlobalExceptionMiddleware(
        RequestDelegate next,
        ILogger<GlobalExceptionMiddleware> logger,
        IHostEnvironment environment)
    {
        _next = next;
        _logger = logger;
        _environment = environment;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (Exception ex) when (!context.Response.HasStarted)
        {
            await HandleExceptionAsync(context, ex);
        }
    }

    private async Task HandleExceptionAsync(HttpContext context, Exception exception)
    {
        var (statusCode, title, type, detail) = MapException(exception);

        if (statusCode >= StatusCodes.Status500InternalServerError)
        {
            _logger.LogError(exception, "Unhandled exception on {Method} {Path}", context.Request.Method, context.Request.Path);
        }
        else
        {
            _logger.LogWarning(exception, "Handled application exception ({StatusCode}) on {Method} {Path}", statusCode, context.Request.Method, context.Request.Path);
        }

        var problem = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Type = type,
            Detail = detail,
            Instance = context.Request.Path
        };

        context.Response.Headers.Remove("Content-Length");
        context.Response.Headers.Remove("Content-Encoding");
        context.Response.Headers.Remove("Transfer-Encoding");
        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/problem+json; charset=utf-8";

        await JsonSerializer.SerializeAsync(context.Response.Body, problem, SerializerOptions, CancellationToken.None);
    }

    private (int StatusCode, string Title, string Type, string Detail) MapException(Exception exception)
    {
        return exception switch
        {
            NotFoundException ex => (
                StatusCodes.Status404NotFound,
                "Không tìm thấy tài nguyên",
                "https://tools.ietf.org/html/rfc9110#section-15.5.5",
                ex.Message),
            ConflictException ex => (
                StatusCodes.Status409Conflict,
                "Xung đột dữ liệu",
                "https://tools.ietf.org/html/rfc9110#section-15.5.10",
                ex.Message),
            BusinessRuleException ex => (
                StatusCodes.Status400BadRequest,
                "Yêu cầu không hợp lệ",
                "https://tools.ietf.org/html/rfc9110#section-15.5.1",
                ex.Message),
            ForbiddenException ex => (
                StatusCodes.Status403Forbidden,
                "Không có quyền truy cập",
                "https://tools.ietf.org/html/rfc9110#section-15.5.4",
                ex.Message),
            UnauthorizedAccessException ex => (
                StatusCodes.Status401Unauthorized,
                "Chưa xác thực",
                "https://tools.ietf.org/html/rfc9110#section-15.5.2",
                string.IsNullOrWhiteSpace(ex.Message) ? "Bạn cần đăng nhập để thực hiện thao tác này." : ex.Message),
            _ => (
                StatusCodes.Status500InternalServerError,
                "Lỗi hệ thống",
                "https://tools.ietf.org/html/rfc9110#section-15.6.1",
                _environment.IsDevelopment()
                    ? exception.Message
                    : "Đã xảy ra lỗi nội bộ. Vui lòng thử lại sau.")
        };
    }
}
