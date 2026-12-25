using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.DTOs.Inventory;
using ShopGiaiKhat.Api.Services.Inventory;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/purchase-orders")]
[Authorize(Roles = "Admin,Warehouse")]
public sealed class PurchaseOrdersController : ControllerBase
{
    private readonly IPurchaseOrderService _purchaseOrderService;

    public PurchaseOrdersController(IPurchaseOrderService purchaseOrderService)
    {
        _purchaseOrderService = purchaseOrderService;
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponse<PagedResult<PurchaseOrderDto>>>> GetPurchaseOrders(
        [FromQuery] PurchaseOrderQueryParams query,
        CancellationToken cancellationToken)
    {
        var result = await _purchaseOrderService.GetPurchaseOrdersAsync(query, cancellationToken);
        return Ok(ApiResponse<PagedResult<PurchaseOrderDto>>.Ok(result));
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ApiResponse<PurchaseOrderDto>>> GetPurchaseOrderById(
        int id,
        CancellationToken cancellationToken)
    {
        var po = await _purchaseOrderService.GetPurchaseOrderByIdAsync(id, cancellationToken);
        return Ok(ApiResponse<PurchaseOrderDto>.Ok(po));
    }

    [HttpPost]
    public async Task<ActionResult<ApiResponse<PurchaseOrderDto>>> CreatePurchaseOrder(
        [FromBody] CreatePurchaseOrderRequest request,
        CancellationToken cancellationToken)
    {
        var staffId = GetCurrentUserId();
        var po = await _purchaseOrderService.CreatePurchaseOrderAsync(staffId, request, cancellationToken);
        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<PurchaseOrderDto>.Ok(po, "Tạo phiếu nhập hàng thành công."));
    }

    [HttpPost("{id:int}/receive")]
    public async Task<ActionResult<ApiResponse<PurchaseOrderDto>>> ReceivePurchaseOrder(
        int id,
        CancellationToken cancellationToken)
    {
        var staffId = GetCurrentUserId();
        var po = await _purchaseOrderService.ReceivePurchaseOrderAsync(id, staffId, cancellationToken);
        return Ok(ApiResponse<PurchaseOrderDto>.Ok(po, "Nhận kho thành công."));
    }

    [HttpPost("{id:int}/cancel")]
    public async Task<ActionResult<ApiResponse<PurchaseOrderDto>>> CancelPurchaseOrder(
        int id,
        CancellationToken cancellationToken)
    {
        var po = await _purchaseOrderService.CancelPurchaseOrderAsync(id, cancellationToken);
        return Ok(ApiResponse<PurchaseOrderDto>.Ok(po, "Đã hủy phiếu nhập hàng."));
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
}
