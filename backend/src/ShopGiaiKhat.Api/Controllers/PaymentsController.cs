using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Configurations;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.Services.Payments;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/payments")]
public sealed class PaymentsController : ControllerBase
{
    private readonly IPaymentService _paymentService;
    private readonly VnpaySettings _vnpaySettings;

    public PaymentsController(IPaymentService paymentService, IOptions<VnpaySettings> vnpayOptions)
    {
        _paymentService = paymentService;
        _vnpaySettings = vnpayOptions.Value;
    }

    [HttpGet("vietqr/{orderCode}")]
    [Authorize(Roles = "Customer,Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<VietQrInfoDto>>> GetVietQr(
        string orderCode,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        var role = GetCurrentUserRole();
        var result = await _paymentService.GetVietQrInfoAsync(orderCode, userId, role, cancellationToken);
        return Ok(ApiResponse<VietQrInfoDto>.Ok(result));
    }

    [HttpPost("vnpay-create/{orderCode}")]
    [Authorize(Roles = "Customer,Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<VnpayCreateResultDto>>> CreateVnpayPayment(
        string orderCode,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        var role = GetCurrentUserRole();
        var clientIp = NormalizeClientIp(HttpContext.Connection.RemoteIpAddress);
        var result = await _paymentService.CreateVnpayPaymentAsync(orderCode, userId, role, clientIp, cancellationToken);
        return Ok(ApiResponse<VnpayCreateResultDto>.Ok(result));
    }

    [HttpPost("vnpay-mock-sign")]
    [Authorize(Roles = "Customer,Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<VnpayMockSignResultDto>>> CreateMockSign(
        [FromBody] VnpayMockSignRequest request,
        CancellationToken cancellationToken)
    {
        if (!_paymentService.IsMockGatewayEnabled)
        {
            return NotFound();
        }

        var userId = GetCurrentUserId();
        var role = GetCurrentUserRole();
        var result = await _paymentService.CreateMockSignedCallbackAsync(request, userId, role, cancellationToken);
        return Ok(ApiResponse<VnpayMockSignResultDto>.Ok(result));
    }

    [HttpGet("vnpay-ipn")]
    [AllowAnonymous]
    public async Task<IActionResult> VnpayIpn(CancellationToken cancellationToken)
    {
        var result = await _paymentService.ProcessVnpayCallbackAsync(Request.Query, cancellationToken);
        var payload = new { rspCode = result.RspCode, message = result.Message };

        return result.Outcome switch
        {
            VnpayCallbackOutcome.InvalidSignature
                or VnpayCallbackOutcome.InvalidAmount
                or VnpayCallbackOutcome.InvalidParameters => BadRequest(payload),
            VnpayCallbackOutcome.OrderNotFound => NotFound(payload),
            VnpayCallbackOutcome.OrderAlreadyCancelled
                or VnpayCallbackOutcome.OrderStateChanged => Conflict(payload),
            _ => Ok(payload)
        };
    }

    [HttpGet("vnpay-return")]
    [AllowAnonymous]
    public async Task<IActionResult> VnpayReturn(CancellationToken cancellationToken)
    {
        var result = await _paymentService.ProcessVnpayCallbackAsync(Request.Query, cancellationToken);
        var payload = new { rspCode = result.RspCode, message = result.Message };

        switch (result.Outcome)
        {
            case VnpayCallbackOutcome.InvalidSignature:
            case VnpayCallbackOutcome.InvalidAmount:
            case VnpayCallbackOutcome.InvalidParameters:
                return BadRequest(payload);
            case VnpayCallbackOutcome.OrderNotFound:
                return NotFound(payload);
            case VnpayCallbackOutcome.OrderAlreadyCancelled:
            case VnpayCallbackOutcome.OrderStateChanged:
                return Conflict(payload);
            default:
                var status = result.Outcome is VnpayCallbackOutcome.ConfirmedPaid or VnpayCallbackOutcome.AlreadyPaid
                    ? "success"
                    : "failed";
                var frontendBase = ResolveSafeFrontendBase();
                var target = $"{frontendBase}/{Uri.EscapeDataString(result.OrderCode ?? string.Empty)}?payment={status}";
                return Redirect(target);
        }
    }

    private static string NormalizeClientIp(System.Net.IPAddress? remoteIp)
    {
        if (remoteIp is null || System.Net.IPAddress.IsLoopback(remoteIp))
        {
            return "127.0.0.1";
        }

        return remoteIp.IsIPv4MappedToIPv6
            ? remoteIp.MapToIPv4().ToString()
            : remoteIp.ToString();
    }

    private string ResolveSafeFrontendBase()
    {
        var configured = _vnpaySettings.FrontendReturnUrl?.Trim().TrimEnd('/');
        if (string.IsNullOrWhiteSpace(configured))
        {
            return "/orders";
        }

        if (configured.StartsWith('/') && !configured.StartsWith("//", StringComparison.Ordinal))
        {
            return configured;
        }

        if (Uri.TryCreate(configured, UriKind.Absolute, out var uri) &&
            (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
        {
            return configured;
        }

        return "/orders";
    }

    private int GetCurrentUserId()
    {
        var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(rawId, out var userId))
        {
            throw new UnauthorizedAccessException("Không xác định được người dùng từ phiên đăng nhập.");
        }

        return userId;
    }

    private UserRole GetCurrentUserRole()
    {
        var rawRole = User.FindFirstValue(ClaimTypes.Role);
        if (!Enum.TryParse<UserRole>(rawRole, ignoreCase: true, out var role))
        {
            throw new ForbiddenException("Không xác định được vai trò người dùng.");
        }

        return role;
    }
}
