using Microsoft.AspNetCore.Http;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Services.Payments;

public sealed class VietQrInfoDto
{
    public string OrderCode { get; init; } = string.Empty;
    public decimal Amount { get; init; }
    public string BankId { get; init; } = string.Empty;
    public string AccountNo { get; init; } = string.Empty;
    public string AccountName { get; init; } = string.Empty;
    public string Template { get; init; } = "compact2";
    public string QrUrl { get; init; } = string.Empty;
    public DateTime? ExpiresAt { get; init; }
    public PaymentStatus PaymentStatus { get; init; }
    public OrderStatus OrderStatus { get; init; }
}

public sealed class VnpayCreateResultDto
{
    public string PaymentUrl { get; init; } = string.Empty;
    public bool IsMock { get; init; }
    public string OrderCode { get; init; } = string.Empty;
    public decimal Amount { get; init; }
    public DateTime? ExpiresAt { get; init; }
}

public sealed class VnpayMockSignRequest
{
    public string OrderCode { get; set; } = string.Empty;
    public bool Success { get; set; } = true;
    public string? ResponseCode { get; set; }
    public string? TransactionStatus { get; set; }
    public string? TransactionNo { get; set; }
}

public sealed class VnpayMockSignResultDto
{
    public string CallbackUrl { get; init; } = string.Empty;
    public string IpnUrl { get; init; } = string.Empty;
}

public enum VnpayCallbackOutcome
{
    ConfirmedPaid,
    AlreadyPaid,
    FailedAndCancelled,
    AlreadyFailedOrCancelled,
    InvalidSignature,
    InvalidAmount,
    InvalidParameters,
    OrderNotFound,
    OrderAlreadyCancelled,
    OrderStateChanged
}

public sealed class VnpayCallbackResult
{
    public VnpayCallbackOutcome Outcome { get; init; }
    public bool IsSuccess { get; init; }
    public string? OrderCode { get; init; }
    public string RspCode { get; init; } = "99";
    public string Message { get; init; } = string.Empty;
}

public interface IPaymentService
{
    bool IsMockGatewayEnabled { get; }

    Task<VietQrInfoDto> GetVietQrInfoAsync(
        string orderCode,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct = default);

    Task<VnpayCreateResultDto> CreateVnpayPaymentAsync(
        string orderCode,
        int actorUserId,
        UserRole actorRole,
        string clientIp,
        CancellationToken ct = default);

    Task<VnpayMockSignResultDto> CreateMockSignedCallbackAsync(
        VnpayMockSignRequest request,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct = default);

    Task<VnpayCallbackResult> ProcessVnpayCallbackAsync(
        IQueryCollection query,
        CancellationToken ct = default);
}
