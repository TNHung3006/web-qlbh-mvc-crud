using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.DTOs.Inventory;
using ShopGiaiKhat.Api.Services.Inventory;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/inventory")]
[Authorize(Roles = "Admin,Warehouse")]
public sealed class InventoryController : ControllerBase
{
    private readonly IPurchaseOrderService _purchaseOrderService;

    public InventoryController(IPurchaseOrderService purchaseOrderService)
    {
        _purchaseOrderService = purchaseOrderService;
    }

    [HttpGet("transactions")]
    public async Task<ActionResult<ApiResponse<PagedResult<InventoryTransactionDto>>>> GetTransactions(
        [FromQuery] InventoryTransactionQueryParams query,
        CancellationToken cancellationToken)
    {
        var result = await _purchaseOrderService.GetInventoryTransactionsAsync(query, cancellationToken);
        return Ok(ApiResponse<PagedResult<InventoryTransactionDto>>.Ok(result));
    }

    [HttpGet("low-stock")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<LowStockProductDto>>>> GetLowStock(
        CancellationToken cancellationToken)
    {
        var items = await _purchaseOrderService.GetLowStockProductsAsync(cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<LowStockProductDto>>.Ok(items));
    }

    [HttpPost("adjust")]
    public async Task<ActionResult<ApiResponse<InventoryTransactionDto>>> AdjustInventory(
        [FromBody] AdjustInventoryRequest request,
        CancellationToken cancellationToken)
    {
        var staffId = GetCurrentUserId();
        var result = await _purchaseOrderService.AdjustInventoryAsync(staffId, request, cancellationToken);
        return Ok(ApiResponse<InventoryTransactionDto>.Ok(result, "Điều chỉnh tồn kho thành công."));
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
