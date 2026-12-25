using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.DTOs.Vouchers;
using ShopGiaiKhat.Api.Services.Vouchers;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1")]
public sealed class VouchersController : ControllerBase
{
    private readonly IVoucherService _voucherService;

    public VouchersController(IVoucherService voucherService)
    {
        _voucherService = voucherService;
    }

    /// <summary>
    /// Lists currently active, in-window, non-exhausted vouchers for Storefront and POS.
    /// </summary>
    [HttpGet("vouchers/active")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<VoucherDto>>>> GetActiveVouchers(
        CancellationToken cancellationToken)
    {
        var result = await _voucherService.GetActiveVouchersAsync(DateTime.UtcNow, cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<VoucherDto>>.Ok(result));
    }

    /// <summary>
    /// Validates a voucher code and calculates the discount preview for Storefront or POS.
    /// Uses authenticated user's NameIdentifier claim to enforce UsageLimitPerUser when logged in.
    /// </summary>
    [HttpPost("vouchers/preview")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<VoucherPreviewDto>>> PreviewVoucher(
        [FromBody] PreviewVoucherRequest request,
        CancellationToken cancellationToken)
    {
        int? customerId = null;
        if (User.Identity?.IsAuthenticated == true)
        {
            var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (int.TryParse(rawId, out var parsedId))
            {
                customerId = parsedId;
            }
        }

        var calc = await _voucherService.ValidateAndCalculateAsync(
            request.Code,
            request.Subtotal,
            customerId,
            DateTime.UtcNow,
            cancellationToken);

        var dto = new VoucherPreviewDto
        {
            VoucherId = calc.Voucher.Id,
            Code = calc.Voucher.Code,
            Name = calc.Voucher.Name,
            DiscountType = calc.Voucher.DiscountType,
            DiscountValue = calc.Voucher.DiscountValue,
            MaxDiscountAmount = calc.Voucher.MaxDiscountAmount,
            MinOrderAmount = calc.Voucher.MinOrderAmount,
            Subtotal = request.Subtotal,
            DiscountAmount = calc.DiscountAmount,
            FinalSubtotal = Math.Max(0m, request.Subtotal - calc.DiscountAmount)
        };

        return Ok(ApiResponse<VoucherPreviewDto>.Ok(dto, "Áp dụng mã giảm giá hợp lệ."));
    }

    [HttpGet("admin/vouchers")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<PagedResult<VoucherDto>>>> GetAdminVouchers(
        [FromQuery] VoucherQueryParams queryParams,
        CancellationToken cancellationToken)
    {
        var result = await _voucherService.GetAdminVouchersAsync(queryParams, cancellationToken);
        return Ok(ApiResponse<PagedResult<VoucherDto>>.Ok(result));
    }

    [HttpGet("admin/vouchers/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<VoucherDto>>> GetAdminVoucherById(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await _voucherService.GetAdminVoucherByIdAsync(id, cancellationToken);
        return Ok(ApiResponse<VoucherDto>.Ok(result));
    }

    [HttpPost("admin/vouchers")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<VoucherDto>>> CreateVoucher(
        [FromBody] CreateVoucherRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _voucherService.CreateAsync(request, cancellationToken);
        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<VoucherDto>.Ok(created, "Đã tạo mã giảm giá."));
    }

    [HttpPut("admin/vouchers/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<VoucherDto>>> UpdateVoucher(
        int id,
        [FromBody] UpdateVoucherRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await _voucherService.UpdateAsync(id, request, cancellationToken);
        return Ok(ApiResponse<VoucherDto>.Ok(updated, "Đã cập nhật mã giảm giá."));
    }

    [HttpPatch("admin/vouchers/{id:int}/toggle")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<VoucherDto>>> ToggleVoucherActive(
        int id,
        CancellationToken cancellationToken)
    {
        var updated = await _voucherService.ToggleActiveAsync(id, cancellationToken);
        var message = updated.IsActive ? "Đã kích hoạt mã giảm giá." : "Đã tạm ngưng mã giảm giá.";
        return Ok(ApiResponse<VoucherDto>.Ok(updated, message));
    }

    [HttpDelete("admin/vouchers/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteVoucher(int id, CancellationToken cancellationToken)
    {
        await _voucherService.DeleteAsync(id, cancellationToken);
        return NoContent();
    }
}
