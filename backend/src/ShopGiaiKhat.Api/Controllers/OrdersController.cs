using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Orders;
using ShopGiaiKhat.Api.Helpers;
using ShopGiaiKhat.Api.Services.Orders;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1")]
public sealed class OrdersController : ControllerBase
{
    private readonly ISalesOrderService _salesOrderService;

    public OrdersController(ISalesOrderService salesOrderService)
    {
        _salesOrderService = salesOrderService;
    }

    [HttpPost("orders/checkout")]
    [Authorize(Roles = "Customer")]
    public async Task<ActionResult<ApiResponse<SalesOrderDto>>> Checkout(
        [FromBody] CreateOnlineOrderRequest request,
        CancellationToken cancellationToken)
    {
        var customerId = GetCurrentUserId();
        var order = await _salesOrderService.CreateOnlineOrderAsync(customerId, request, cancellationToken);
        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<SalesOrderDto>.Ok(order, "Đặt hàng thành công."));
    }

    [HttpGet("orders/my")]
    [Authorize(Roles = "Customer")]
    public async Task<ActionResult<ApiResponse<PagedResult<SalesOrderDto>>>> GetMyOrders(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var customerId = GetCurrentUserId();
        var result = await _salesOrderService.GetMyOrdersAsync(customerId, page, pageSize, cancellationToken);
        return Ok(ApiResponse<PagedResult<SalesOrderDto>>.Ok(result));
    }

    [HttpGet("orders/{code}")]
    [Authorize(Roles = "Customer,Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<SalesOrderDto>>> GetOrderByCode(
        string code,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        var role = GetCurrentUserRole();
        var order = await _salesOrderService.GetOrderByCodeAsync(code, userId, role, cancellationToken);
        return Ok(ApiResponse<SalesOrderDto>.Ok(order));
    }

    [HttpGet("orders/{id:int}/invoice-pdf")]
    [Authorize(Roles = "Customer,Admin,Cashier")]
    public async Task<IActionResult> GetInvoicePdf(
        int id,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        var role = GetCurrentUserRole();
        var order = await _salesOrderService.GetOrderForInvoiceAsync(id, userId, role, cancellationToken);
        var pdfBytes = PdfInvoiceGenerator.Generate(order);
        return File(pdfBytes, "application/pdf", $"HoaDon-{order.OrderCode}.pdf");
    }

    [HttpPost("orders/{id:int}/cancel")]
    [Authorize(Roles = "Customer,Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<SalesOrderDto>>> CancelOrder(
        int id,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] CancelOrderRequest? request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        var role = GetCurrentUserRole();
        var order = await _salesOrderService.CancelOrderAsync(id, userId, role, request?.Reason, cancellationToken);
        return Ok(ApiResponse<SalesOrderDto>.Ok(order, "Đã hủy đơn hàng."));
    }

    [HttpGet("admin/orders")]
    [Authorize(Roles = "Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<PagedResult<SalesOrderDto>>>> GetAdminOrders(
        [FromQuery] OrderQueryParams queryParams,
        CancellationToken cancellationToken)
    {
        var result = await _salesOrderService.GetAdminOrdersAsync(queryParams, cancellationToken);
        return Ok(ApiResponse<PagedResult<SalesOrderDto>>.Ok(result));
    }

    [HttpPatch("admin/orders/{id:int}/status")]
    [Authorize(Roles = "Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<SalesOrderDto>>> UpdateOrderStatus(
        int id,
        [FromBody] UpdateOrderStatusRequest request,
        CancellationToken cancellationToken)
    {
        var staffId = GetCurrentUserId();
        var role = GetCurrentUserRole();
        var order = await _salesOrderService.UpdateOrderStatusAsync(
            id,
            request.Status,
            staffId,
            role,
            request.CancelReason,
            cancellationToken);
        return Ok(ApiResponse<SalesOrderDto>.Ok(order, "Đã cập nhật trạng thái đơn hàng."));
    }

    [HttpPost("admin/orders/{id:int}/confirm-payment")]
    [Authorize(Roles = "Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<SalesOrderDto>>> ConfirmPayment(
        int id,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] ConfirmPaymentRequest? request,
        CancellationToken cancellationToken)
    {
        var staffId = GetCurrentUserId();
        var order = await _salesOrderService.ConfirmPaymentAsync(
            id,
            staffId,
            request?.TransactionRef,
            cancellationToken);
        return Ok(ApiResponse<SalesOrderDto>.Ok(order, "Đã xác nhận thanh toán."));
    }

    [HttpPost("admin/orders/{id:int}/refund")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<SalesOrderDto>>> RefundOrder(
        int id,
        [FromBody] RefundOrderRequest request,
        CancellationToken cancellationToken)
    {
        var adminUserId = GetCurrentUserId();
        var order = await _salesOrderService.RefundOrderAsync(id, adminUserId, request.Reason, cancellationToken);
        return Ok(ApiResponse<SalesOrderDto>.Ok(order, "Đã hoàn tiền và hoàn kho đơn hàng."));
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
