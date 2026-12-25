using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Auth;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/admin")]
public sealed class UsersController : ControllerBase
{
    private const int BcryptWorkFactor = 11;
    private readonly AppDbContext _db;

    public UsersController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet("staff")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<PagedResult<StaffListItemDto>>>> GetStaff(
        [FromQuery] string? search,
        [FromQuery] UserRole? role,
        [FromQuery] bool? isActive,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _db.Users
            .AsNoTracking()
            .Where(u => u.Role != UserRole.Customer);

        if (role.HasValue)
        {
            if (!Enum.IsDefined(role.Value))
            {
                throw new BusinessRuleException("Vai trò lọc không hợp lệ.");
            }

            if (role.Value == UserRole.Customer)
            {
                return Ok(ApiResponse<PagedResult<StaffListItemDto>>.Ok(
                    new PagedResult<StaffListItemDto>(Array.Empty<StaffListItemDto>(), 0, page, pageSize)));
            }

            query = query.Where(u => u.Role == role.Value);
        }

        if (isActive.HasValue)
        {
            query = query.Where(u => u.IsActive == isActive.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(u =>
                u.Username.ToLower().Contains(term) ||
                u.FullName.ToLower().Contains(term) ||
                u.Phone.ToLower().Contains(term) ||
                (u.Email != null && u.Email.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(u => u.CreatedAt)
            .ThenBy(u => u.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new StaffListItemDto
            {
                Id = u.Id,
                Username = u.Username,
                FullName = u.FullName,
                Phone = u.Phone,
                Email = u.Email,
                AvatarUrl = u.AvatarUrl,
                Role = u.Role.ToString(),
                Address = u.Address,
                WardId = u.WardId,
                WardName = u.Ward != null ? u.Ward.Name : null,
                ProvinceId = u.Ward != null ? u.Ward.ProvinceId : null,
                ProvinceName = u.Ward != null ? u.Ward.Province.Name : null,
                IsActive = u.IsActive,
                CreatedAt = u.CreatedAt,
                UpdatedAt = u.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<PagedResult<StaffListItemDto>>.Ok(
            new PagedResult<StaffListItemDto>(items, totalCount, page, pageSize)));
    }

    [HttpPost("staff")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<StaffListItemDto>>> CreateStaff(
        [FromBody] CreateStaffRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!Enum.IsDefined(request.Role) || request.Role == UserRole.Customer)
        {
            throw new BusinessRuleException("Vai trò nhân viên không hợp lệ.");
        }

        var username = request.Username.Trim();
        var lowerUsername = username.ToLowerInvariant();
        var exists = await _db.Users
            .IgnoreQueryFilters()
            .AnyAsync(u => u.Username.ToLower() == lowerUsername, cancellationToken);

        if (exists)
        {
            throw new ConflictException($"Tên đăng nhập '{username}' đã tồn tại.");
        }

        await EnsureWardExistsAsync(request.WardId, cancellationToken);

        var now = DateTime.UtcNow;
        var staff = new User
        {
            Username = username,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password, BcryptWorkFactor),
            FullName = request.FullName.Trim(),
            Phone = request.Phone.Trim(),
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
            Role = request.Role,
            Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim(),
            WardId = request.WardId,
            IsActive = request.IsActive,
            IsDeleted = false,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Users.Add(staff);
        await _db.SaveChangesAsync(cancellationToken);

        var dto = await GetStaffDtoByIdAsync(staff.Id, cancellationToken);
        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<StaffListItemDto>.Ok(dto, "Tạo tài khoản nhân viên thành công."));
    }

    [HttpPut("staff/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<StaffListItemDto>>> UpdateStaff(
        int id,
        [FromBody] UpdateStaffRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!Enum.IsDefined(request.Role) || request.Role == UserRole.Customer)
        {
            throw new BusinessRuleException("Vai trò nhân viên không hợp lệ.");
        }

        var staff = await _db.Users
            .FirstOrDefaultAsync(u => u.Id == id && u.Role != UserRole.Customer, cancellationToken);

        if (staff is null)
        {
            throw new NotFoundException($"Không tìm thấy nhân viên có mã {id}.");
        }

        var currentUserId = GetCurrentUserId();
        var isDemotingOrDisablingAdmin = staff.Role == UserRole.Admin &&
                                         staff.IsActive &&
                                         (request.Role != UserRole.Admin || !request.IsActive);

        if (id == currentUserId && isDemotingOrDisablingAdmin)
        {
            throw new BusinessRuleException("Bạn không thể tự hạ quyền hoặc vô hiệu hóa tài khoản Admin của chính mình.");
        }

        if (isDemotingOrDisablingAdmin)
        {
            var activeAdminCount = await _db.Users
                .CountAsync(u => u.Role == UserRole.Admin && u.IsActive, cancellationToken);

            if (activeAdminCount <= 1)
            {
                throw new BusinessRuleException("Không thể hạ quyền hoặc vô hiệu hóa tài khoản Admin hoạt động cuối cùng.");
            }
        }

        await EnsureWardExistsAsync(request.WardId, cancellationToken);

        var now = DateTime.UtcNow;
        var roleChanged = staff.Role != request.Role;
        staff.FullName = request.FullName.Trim();
        staff.Phone = request.Phone.Trim();
        staff.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        staff.Role = request.Role;
        staff.Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();
        staff.WardId = request.WardId;
        staff.IsActive = request.IsActive;
        staff.UpdatedAt = now;

        var shouldRevokeTokens = !request.IsActive || roleChanged;
        if (!string.IsNullOrWhiteSpace(request.NewPassword))
        {
            staff.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword, BcryptWorkFactor);
            shouldRevokeTokens = true;
        }

        if (shouldRevokeTokens)
        {
            await RevokeUserRefreshTokensAsync(staff.Id, now, cancellationToken);
        }

        await _db.SaveChangesAsync(cancellationToken);

        var dto = await GetStaffDtoByIdAsync(staff.Id, cancellationToken);
        return Ok(ApiResponse<StaffListItemDto>.Ok(dto, "Cập nhật nhân viên thành công."));
    }

    [HttpDelete("staff/{id:int}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<object?>>> DeleteStaff(
        int id,
        CancellationToken cancellationToken = default)
    {
        var staff = await _db.Users
            .FirstOrDefaultAsync(u => u.Id == id && u.Role != UserRole.Customer, cancellationToken);

        if (staff is null)
        {
            throw new NotFoundException($"Không tìm thấy nhân viên có mã {id}.");
        }

        var currentUserId = GetCurrentUserId();
        if (id == currentUserId)
        {
            throw new BusinessRuleException("Bạn không thể tự xóa tài khoản của chính mình.");
        }

        if (staff.Role == UserRole.Admin && staff.IsActive)
        {
            var activeAdminCount = await _db.Users
                .CountAsync(u => u.Role == UserRole.Admin && u.IsActive, cancellationToken);

            if (activeAdminCount <= 1)
            {
                throw new BusinessRuleException("Không thể xóa tài khoản Admin hoạt động cuối cùng.");
            }
        }

        var now = DateTime.UtcNow;
        staff.IsDeleted = true;
        staff.IsActive = false;
        staff.UpdatedAt = now;

        await RevokeUserRefreshTokensAsync(staff.Id, now, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(ApiResponse<object?>.Ok(null, "Đã xóa nhân viên."));
    }

    [HttpGet("customers")]
    [Authorize(Roles = "Admin,Cashier")]
    public async Task<ActionResult<ApiResponse<PagedResult<CustomerListItemDto>>>> GetCustomers(
        [FromQuery] string? search,
        [FromQuery] bool? isActive,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _db.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRole.Customer);

        if (isActive.HasValue)
        {
            query = query.Where(u => u.IsActive == isActive.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(u =>
                u.Username.ToLower().Contains(term) ||
                u.FullName.ToLower().Contains(term) ||
                u.Phone.ToLower().Contains(term) ||
                (u.Email != null && u.Email.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(u => u.CreatedAt)
            .ThenBy(u => u.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new CustomerListItemDto
            {
                Id = u.Id,
                Username = u.Username,
                FullName = u.FullName,
                Phone = u.Phone,
                Email = u.Email,
                AvatarUrl = u.AvatarUrl,
                Address = u.Address,
                WardId = u.WardId,
                WardName = u.Ward != null ? u.Ward.Name : null,
                ProvinceId = u.Ward != null ? u.Ward.ProvinceId : null,
                ProvinceName = u.Ward != null ? u.Ward.Province.Name : null,
                IsActive = u.IsActive,
                CreatedAt = u.CreatedAt
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<PagedResult<CustomerListItemDto>>.Ok(
            new PagedResult<CustomerListItemDto>(items, totalCount, page, pageSize)));
    }

    private int GetCurrentUserId()
    {
        var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(rawId, out var userId))
        {
            throw new UnauthorizedAccessException("Token không hợp lệ.");
        }

        return userId;
    }

    private async Task<StaffListItemDto> GetStaffDtoByIdAsync(int id, CancellationToken cancellationToken)
    {
        return await _db.Users
            .AsNoTracking()
            .Where(u => u.Id == id)
            .Select(u => new StaffListItemDto
            {
                Id = u.Id,
                Username = u.Username,
                FullName = u.FullName,
                Phone = u.Phone,
                Email = u.Email,
                AvatarUrl = u.AvatarUrl,
                Role = u.Role.ToString(),
                Address = u.Address,
                WardId = u.WardId,
                WardName = u.Ward != null ? u.Ward.Name : null,
                ProvinceId = u.Ward != null ? u.Ward.ProvinceId : null,
                ProvinceName = u.Ward != null ? u.Ward.Province.Name : null,
                IsActive = u.IsActive,
                CreatedAt = u.CreatedAt,
                UpdatedAt = u.UpdatedAt
            })
            .SingleAsync(cancellationToken);
    }

    private async Task EnsureWardExistsAsync(int? wardId, CancellationToken cancellationToken)
    {
        if (!wardId.HasValue)
        {
            return;
        }

        var exists = await _db.Wards.AnyAsync(w => w.Id == wardId.Value, cancellationToken);
        if (!exists)
        {
            throw new BusinessRuleException($"Phường/Xã có mã {wardId.Value} không tồn tại.");
        }
    }

    private async Task RevokeUserRefreshTokensAsync(int userId, DateTime now, CancellationToken cancellationToken)
    {
        var activeTokens = await _db.RefreshTokens
            .Where(rt => rt.UserId == userId && rt.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
        }
    }
}
