using System.ComponentModel.DataAnnotations;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.DTOs.Vouchers;

public sealed class VoucherDto
{
    public int Id { get; init; }
    public string Code { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public DiscountType DiscountType { get; init; }
    public decimal DiscountValue { get; init; }
    public decimal? MaxDiscountAmount { get; init; }
    public decimal MinOrderAmount { get; init; }
    public int? UsageLimit { get; init; }
    public int? UsageLimitPerUser { get; init; }
    public int UsedCount { get; init; }
    public DateTime StartAt { get; init; }
    public DateTime EndAt { get; init; }
    public bool IsActive { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
}

public sealed class VoucherQueryParams
{
    public string? Search { get; init; }
    public bool? IsActive { get; init; }
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 20;
}

public sealed class CreateVoucherRequest
{
    [Required(ErrorMessage = "Vui lòng nhập mã giảm giá.")]
    [MaxLength(32, ErrorMessage = "Mã giảm giá tối đa 32 ký tự.")]
    public string Code { get; init; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập tên chương trình giảm giá.")]
    [MaxLength(150, ErrorMessage = "Tên chương trình tối đa 150 ký tự.")]
    public string Name { get; init; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng chọn loại giảm giá.")]
    public DiscountType DiscountType { get; init; }

    public decimal DiscountValue { get; init; }
    public decimal? MaxDiscountAmount { get; init; }
    public decimal MinOrderAmount { get; init; }
    public int? UsageLimit { get; init; }
    public int? UsageLimitPerUser { get; init; } = 1;
    public DateTime StartAt { get; init; }
    public DateTime EndAt { get; init; }
    public bool IsActive { get; init; } = true;
}

public sealed class UpdateVoucherRequest
{
    [Required(ErrorMessage = "Vui lòng nhập mã giảm giá.")]
    [MaxLength(32, ErrorMessage = "Mã giảm giá tối đa 32 ký tự.")]
    public string Code { get; init; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập tên chương trình giảm giá.")]
    [MaxLength(150, ErrorMessage = "Tên chương trình tối đa 150 ký tự.")]
    public string Name { get; init; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng chọn loại giảm giá.")]
    public DiscountType DiscountType { get; init; }

    public decimal DiscountValue { get; init; }
    public decimal? MaxDiscountAmount { get; init; }
    public decimal MinOrderAmount { get; init; }
    public int? UsageLimit { get; init; }
    public int? UsageLimitPerUser { get; init; } = 1;
    public DateTime StartAt { get; init; }
    public DateTime EndAt { get; init; }
    public bool IsActive { get; init; } = true;
}

public sealed class PreviewVoucherRequest
{
    [Required(ErrorMessage = "Vui lòng nhập mã giảm giá.")]
    [MaxLength(32, ErrorMessage = "Mã giảm giá tối đa 32 ký tự.")]
    public string Code { get; init; } = string.Empty;

    public decimal Subtotal { get; init; }
}

public sealed class VoucherPreviewDto
{
    public int VoucherId { get; init; }
    public string Code { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public DiscountType DiscountType { get; init; }
    public decimal DiscountValue { get; init; }
    public decimal? MaxDiscountAmount { get; init; }
    public decimal MinOrderAmount { get; init; }
    public decimal Subtotal { get; init; }
    public decimal DiscountAmount { get; init; }
    public decimal FinalSubtotal { get; init; }
}
