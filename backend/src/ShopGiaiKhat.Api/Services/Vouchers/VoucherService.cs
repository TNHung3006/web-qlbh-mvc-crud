using System.Globalization;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Vouchers;

namespace ShopGiaiKhat.Api.Services.Vouchers;

public sealed class VoucherService : IVoucherService
{
    private static readonly CultureInfo ViCulture = CultureInfo.GetCultureInfo("vi-VN");
    private readonly AppDbContext _db;

    public VoucherService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<VoucherCalculationResult> ValidateAndCalculateAsync(
        string code,
        decimal subtotal,
        int? customerId,
        DateTime nowUtc,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(code))
        {
            throw new BusinessRuleException("Vui lòng nhập mã giảm giá.");
        }

        if (subtotal < 0m)
        {
            throw new BusinessRuleException("Giá trị đơn hàng không hợp lệ.");
        }

        var normalizedCode = NormalizeCode(code);
        var voucher = await _db.Vouchers
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.Code == normalizedCode, ct);

        if (voucher is null)
        {
            throw new BusinessRuleException("Mã giảm giá không tồn tại.");
        }

        if (!voucher.IsActive)
        {
            throw new BusinessRuleException("Mã giảm giá hiện đang tạm ngưng hoạt động.");
        }

        var checkTime = NormalizeToUtc(nowUtc);
        if (checkTime < voucher.StartAt)
        {
            throw new BusinessRuleException("Mã giảm giá chưa đến thời gian áp dụng.");
        }

        if (checkTime > voucher.EndAt)
        {
            throw new BusinessRuleException("Mã giảm giá đã hết hạn sử dụng.");
        }

        if (voucher.UsageLimit.HasValue && voucher.UsedCount >= voucher.UsageLimit.Value)
        {
            throw new BusinessRuleException("Mã giảm giá đã hết lượt sử dụng.");
        }

        if (subtotal < voucher.MinOrderAmount)
        {
            var formattedMin = voucher.MinOrderAmount.ToString("N0", ViCulture);
            throw new BusinessRuleException($"Đơn hàng tối thiểu {formattedMin}đ để áp dụng mã giảm giá này.");
        }

        if (customerId.HasValue && voucher.UsageLimitPerUser.HasValue)
        {
            var userUsedCount = await _db.SalesOrders
                .AsNoTracking()
                .CountAsync(
                    o => o.CustomerId == customerId.Value
                         && o.VoucherId == voucher.Id
                         && o.OrderStatus != OrderStatus.Cancelled,
                    ct);

            if (userUsedCount >= voucher.UsageLimitPerUser.Value)
            {
                throw new BusinessRuleException("Bạn đã sử dụng hết số lượt cho phép của mã giảm giá này.");
            }
        }

        decimal discount = voucher.DiscountType switch
        {
            DiscountType.Percentage => Math.Floor(subtotal * voucher.DiscountValue / 100m),
            DiscountType.FixedAmount => voucher.DiscountValue,
            _ => 0m
        };

        if (voucher.DiscountType == DiscountType.Percentage && voucher.MaxDiscountAmount.HasValue)
        {
            discount = Math.Min(discount, voucher.MaxDiscountAmount.Value);
        }

        discount = Math.Clamp(discount, 0m, subtotal);

        return new VoucherCalculationResult(voucher, discount);
    }

    public async Task<IReadOnlyList<VoucherDto>> GetActiveVouchersAsync(
        DateTime nowUtc,
        CancellationToken ct = default)
    {
        var checkTime = NormalizeToUtc(nowUtc);

        var items = await _db.Vouchers
            .AsNoTracking()
            .Where(v => v.IsActive
                        && checkTime >= v.StartAt
                        && checkTime <= v.EndAt
                        && (v.UsageLimit == null || v.UsedCount < v.UsageLimit))
            .OrderBy(v => v.EndAt)
            .ThenBy(v => v.Id)
            .ToListAsync(ct);

        return items.Select(MapToDto).ToList();
    }

    public async Task<PagedResult<VoucherDto>> GetAdminVouchersAsync(
        VoucherQueryParams queryParams,
        CancellationToken ct = default)
    {
        var page = Math.Max(1, queryParams.Page);
        var pageSize = Math.Clamp(queryParams.PageSize, 1, 100);

        var query = _db.Vouchers.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(queryParams.Search))
        {
            var term = queryParams.Search.Trim().ToLowerInvariant();
            query = query.Where(v =>
                v.Code.ToLower().Contains(term) ||
                v.Name.ToLower().Contains(term));
        }

        if (queryParams.IsActive.HasValue)
        {
            query = query.Where(v => v.IsActive == queryParams.IsActive.Value);
        }

        var totalCount = await query.CountAsync(ct);
        var rows = await query
            .OrderByDescending(v => v.CreatedAt)
            .ThenByDescending(v => v.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return new PagedResult<VoucherDto>(
            rows.Select(MapToDto).ToList(),
            totalCount,
            page,
            pageSize);
    }

    public async Task<VoucherDto> GetAdminVoucherByIdAsync(int id, CancellationToken ct = default)
    {
        var entity = await _db.Vouchers
            .AsNoTracking()
            .FirstOrDefaultAsync(v => v.Id == id, ct);

        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy mã giảm giá.");
        }

        return MapToDto(entity);
    }

    public async Task<VoucherDto> CreateAsync(CreateVoucherRequest request, CancellationToken ct = default)
    {
        var normalizedCode = NormalizeCode(request.Code);
        var name = request.Name?.Trim() ?? string.Empty;
        var startAt = NormalizeToUtc(request.StartAt);
        var endAt = NormalizeToUtc(request.EndAt);

        ValidateVoucherFields(
            normalizedCode,
            name,
            request.DiscountType,
            request.DiscountValue,
            request.MaxDiscountAmount,
            request.MinOrderAmount,
            request.UsageLimit,
            request.UsageLimitPerUser,
            startAt,
            endAt);

        var codeExists = await _db.Vouchers
            .IgnoreQueryFilters()
            .AnyAsync(v => v.Code == normalizedCode, ct);
        if (codeExists)
        {
            throw new ConflictException($"Mã giảm giá '{normalizedCode}' đã tồn tại.");
        }

        var now = DateTime.UtcNow;
        var entity = new Voucher
        {
            Code = normalizedCode,
            Name = name,
            DiscountType = request.DiscountType,
            DiscountValue = request.DiscountValue,
            MaxDiscountAmount = request.DiscountType == DiscountType.Percentage
                ? request.MaxDiscountAmount
                : null,
            MinOrderAmount = request.MinOrderAmount,
            UsageLimit = request.UsageLimit,
            UsageLimitPerUser = request.UsageLimitPerUser,
            UsedCount = 0,
            StartAt = startAt,
            EndAt = endAt,
            IsActive = request.IsActive,
            IsDeleted = false,
            RowVersion = _db.Database.IsSqlite() ? RandomNumberGenerator.GetBytes(8) : new byte[8],
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Vouchers.Add(entity);
        await _db.SaveChangesAsync(ct);

        return MapToDto(entity);
    }

    public async Task<VoucherDto> UpdateAsync(int id, UpdateVoucherRequest request, CancellationToken ct = default)
    {
        var entity = await _db.Vouchers.FirstOrDefaultAsync(v => v.Id == id, ct);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy mã giảm giá.");
        }

        var normalizedCode = NormalizeCode(request.Code);
        var name = request.Name?.Trim() ?? string.Empty;
        var startAt = NormalizeToUtc(request.StartAt);
        var endAt = NormalizeToUtc(request.EndAt);

        ValidateVoucherFields(
            normalizedCode,
            name,
            request.DiscountType,
            request.DiscountValue,
            request.MaxDiscountAmount,
            request.MinOrderAmount,
            request.UsageLimit,
            request.UsageLimitPerUser,
            startAt,
            endAt);

        if (!string.Equals(entity.Code, normalizedCode, StringComparison.Ordinal))
        {
            var codeExists = await _db.Vouchers
                .IgnoreQueryFilters()
                .AnyAsync(v => v.Code == normalizedCode && v.Id != id, ct);
            if (codeExists)
            {
                throw new ConflictException($"Mã giảm giá '{normalizedCode}' đã tồn tại.");
            }
        }

        entity.Code = normalizedCode;
        entity.Name = name;
        entity.DiscountType = request.DiscountType;
        entity.DiscountValue = request.DiscountValue;
        entity.MaxDiscountAmount = request.DiscountType == DiscountType.Percentage
            ? request.MaxDiscountAmount
            : null;
        entity.MinOrderAmount = request.MinOrderAmount;
        entity.UsageLimit = request.UsageLimit;
        entity.UsageLimitPerUser = request.UsageLimitPerUser;
        entity.StartAt = startAt;
        entity.EndAt = endAt;
        entity.IsActive = request.IsActive;
        entity.UpdatedAt = DateTime.UtcNow;

        if (_db.Database.IsSqlite())
        {
            entity.RowVersion = RandomNumberGenerator.GetBytes(8);
        }

        await _db.SaveChangesAsync(ct);

        return MapToDto(entity);
    }

    public async Task<VoucherDto> ToggleActiveAsync(int id, CancellationToken ct = default)
    {
        var entity = await _db.Vouchers.FirstOrDefaultAsync(v => v.Id == id, ct);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy mã giảm giá.");
        }

        entity.IsActive = !entity.IsActive;
        entity.UpdatedAt = DateTime.UtcNow;

        if (_db.Database.IsSqlite())
        {
            entity.RowVersion = RandomNumberGenerator.GetBytes(8);
        }

        await _db.SaveChangesAsync(ct);

        return MapToDto(entity);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        var entity = await _db.Vouchers.FirstOrDefaultAsync(v => v.Id == id, ct);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy mã giảm giá.");
        }

        entity.IsDeleted = true;
        entity.IsActive = false;
        entity.UpdatedAt = DateTime.UtcNow;

        if (_db.Database.IsSqlite())
        {
            entity.RowVersion = RandomNumberGenerator.GetBytes(8);
        }

        await _db.SaveChangesAsync(ct);
    }

    private static void ValidateVoucherFields(
        string normalizedCode,
        string name,
        DiscountType discountType,
        decimal discountValue,
        decimal? maxDiscountAmount,
        decimal minOrderAmount,
        int? usageLimit,
        int? usageLimitPerUser,
        DateTime startAt,
        DateTime endAt)
    {
        if (string.IsNullOrWhiteSpace(normalizedCode))
        {
            throw new BusinessRuleException("Vui lòng nhập mã giảm giá.");
        }

        if (normalizedCode.Length > 32)
        {
            throw new BusinessRuleException("Mã giảm giá tối đa 32 ký tự.");
        }

        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Vui lòng nhập tên chương trình giảm giá.");
        }

        if (!Enum.IsDefined(discountType))
        {
            throw new BusinessRuleException("Loại giảm giá không hợp lệ.");
        }

        if (discountValue <= 0m)
        {
            throw new BusinessRuleException("Giá trị giảm giá phải lớn hơn 0.");
        }

        if (discountType == DiscountType.Percentage && discountValue > 100m)
        {
            throw new BusinessRuleException("Phần trăm giảm giá không được vượt quá 100%.");
        }

        if (maxDiscountAmount.HasValue && maxDiscountAmount.Value < 0m)
        {
            throw new BusinessRuleException("Mức giảm tối đa không được âm.");
        }

        if (minOrderAmount < 0m)
        {
            throw new BusinessRuleException("Giá trị đơn hàng tối thiểu không được âm.");
        }

        if (usageLimit.HasValue && usageLimit.Value < 1)
        {
            throw new BusinessRuleException("Tổng giới hạn sử dụng phải lớn hơn hoặc bằng 1.");
        }

        if (usageLimitPerUser.HasValue && usageLimitPerUser.Value < 1)
        {
            throw new BusinessRuleException("Giới hạn sử dụng mỗi khách hàng phải lớn hơn hoặc bằng 1.");
        }

        if (endAt <= startAt)
        {
            throw new BusinessRuleException("Thời gian kết thúc phải sau thời gian bắt đầu.");
        }
    }

    private static string NormalizeCode(string code) => code.Trim().ToUpperInvariant();

    private static DateTime NormalizeToUtc(DateTime value) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
    };

    private static VoucherDto MapToDto(Voucher v) => new()
    {
        Id = v.Id,
        Code = v.Code,
        Name = v.Name,
        DiscountType = v.DiscountType,
        DiscountValue = v.DiscountValue,
        MaxDiscountAmount = v.MaxDiscountAmount,
        MinOrderAmount = v.MinOrderAmount,
        UsageLimit = v.UsageLimit,
        UsageLimitPerUser = v.UsageLimitPerUser,
        UsedCount = v.UsedCount,
        StartAt = v.StartAt,
        EndAt = v.EndAt,
        IsActive = v.IsActive,
        CreatedAt = v.CreatedAt,
        UpdatedAt = v.UpdatedAt
    };
}
