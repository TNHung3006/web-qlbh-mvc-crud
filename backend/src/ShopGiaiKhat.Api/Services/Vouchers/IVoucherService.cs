using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Vouchers;

namespace ShopGiaiKhat.Api.Services.Vouchers;

public sealed record VoucherCalculationResult(Voucher Voucher, decimal DiscountAmount);

public interface IVoucherService
{
    Task<VoucherCalculationResult> ValidateAndCalculateAsync(
        string code,
        decimal subtotal,
        int? customerId,
        DateTime nowUtc,
        CancellationToken ct = default);

    Task<IReadOnlyList<VoucherDto>> GetActiveVouchersAsync(
        DateTime nowUtc,
        CancellationToken ct = default);

    Task<PagedResult<VoucherDto>> GetAdminVouchersAsync(
        VoucherQueryParams queryParams,
        CancellationToken ct = default);

    Task<VoucherDto> GetAdminVoucherByIdAsync(
        int id,
        CancellationToken ct = default);

    Task<VoucherDto> CreateAsync(
        CreateVoucherRequest request,
        CancellationToken ct = default);

    Task<VoucherDto> UpdateAsync(
        int id,
        UpdateVoucherRequest request,
        CancellationToken ct = default);

    Task<VoucherDto> ToggleActiveAsync(
        int id,
        CancellationToken ct = default);

    Task DeleteAsync(
        int id,
        CancellationToken ct = default);
}
