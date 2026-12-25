using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Orders;

namespace ShopGiaiKhat.Api.Services.Orders;

public interface ISalesOrderService
{
    Task<SalesOrderDto> CreateOnlineOrderAsync(
        int customerId,
        CreateOnlineOrderRequest req,
        CancellationToken ct = default);

    Task<PagedResult<SalesOrderDto>> GetMyOrdersAsync(
        int customerId,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default);

    Task<SalesOrderDto> GetOrderByCodeAsync(
        string orderCode,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct = default);

    Task<PagedResult<SalesOrderDto>> GetAdminOrdersAsync(
        OrderQueryParams queryParams,
        CancellationToken ct = default);

    Task<SalesOrderDto> CancelOrderAsync(
        int orderId,
        int actorUserId,
        UserRole actorRole,
        string? reason,
        CancellationToken ct = default);

    Task<SalesOrderDto> RefundOrderAsync(
        int orderId,
        int adminUserId,
        string reason,
        CancellationToken ct = default);

    Task<SalesOrderDto> ConfirmPaymentAsync(
        int orderId,
        int staffId,
        string? transactionRef = null,
        CancellationToken ct = default);

    Task<SalesOrderDto> UpdateOrderStatusAsync(
        int orderId,
        OrderStatus nextStatus,
        int staffId,
        UserRole actorRole,
        string? cancelReason = null,
        CancellationToken ct = default);

    Task<SalesOrder> GetOrderForInvoiceAsync(
        int orderId,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct = default);

    Task<int> ExpireUnpaidOrdersAsync(
        DateTime nowUtc,
        CancellationToken ct = default);
}
