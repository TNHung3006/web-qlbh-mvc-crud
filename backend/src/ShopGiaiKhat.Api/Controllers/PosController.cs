using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.DTOs.Orders;
using ShopGiaiKhat.Api.DTOs.Pos;
using ShopGiaiKhat.Api.Services.Pos;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/pos")]
[Authorize(Roles = "Admin,Cashier")]
public sealed class PosController : ControllerBase
{
    private readonly IPosService _posService;

    public PosController(IPosService posService)
    {
        _posService = posService;
    }

    [HttpPost("checkout")]
    public async Task<ActionResult<ApiResponse<SalesOrderDto>>> Checkout(
        [FromBody] PosCheckoutRequest request,
        CancellationToken cancellationToken)
    {
        var staffId = GetCurrentUserId();
        var order = await _posService.CheckoutAsync(staffId, request, cancellationToken);
        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<SalesOrderDto>.Ok(order, "Thanh toán tại quầy thành công."));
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
