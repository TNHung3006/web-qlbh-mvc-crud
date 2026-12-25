using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Configurations;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Auth;

namespace ShopGiaiKhat.Api.Services.Auth;

public sealed class AuthService : IAuthService
{
    private const int BcryptWorkFactor = 11;
    private const string InvalidCredentialsMessage = "Tên đăng nhập hoặc mật khẩu không chính xác.";
    private const string InvalidRefreshTokenMessage = "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.";

    private readonly AppDbContext _db;
    private readonly JwtSettings _jwtSettings;

    public AuthService(AppDbContext db, IOptions<JwtSettings> jwtOptions)
    {
        _db = db;
        _jwtSettings = jwtOptions.Value;
    }

    public async Task<UserProfileDto> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default)
    {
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
        var user = new User
        {
            Username = username,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password, BcryptWorkFactor),
            FullName = request.FullName.Trim(),
            Phone = request.Phone.Trim(),
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
            Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim(),
            WardId = request.WardId,
            Role = UserRole.Customer,
            IsActive = true,
            IsDeleted = false,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetProfileAsync(user.Id, cancellationToken);
    }

    public async Task<AuthTokensResult> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
    {
        var username = request.Username.Trim().ToLowerInvariant();

        var user = await _db.Users
            .Include(u => u.Ward)
                .ThenInclude(w => w!.Province)
            .FirstOrDefaultAsync(u => u.Username.ToLower() == username, cancellationToken);

        if (user is null || !user.IsActive || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            throw new UnauthorizedAccessException(InvalidCredentialsMessage);
        }

        var now = DateTime.UtcNow;
        var (accessToken, accessExpiresAt) = GenerateAccessToken(user, now);
        var (rawRefreshToken, refreshExpiresAt) = CreateAndAddRefreshToken(user.Id, now);

        await _db.SaveChangesAsync(cancellationToken);

        return new AuthTokensResult
        {
            AccessToken = accessToken,
            AccessTokenExpiresAt = accessExpiresAt,
            RefreshToken = rawRefreshToken,
            RefreshTokenExpiresAt = refreshExpiresAt,
            User = MapToProfileDto(user)
        };
    }

    public async Task<AuthTokensResult> RefreshAsync(string rawRefreshToken, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
        {
            throw new UnauthorizedAccessException(InvalidRefreshTokenMessage);
        }

        var tokenHash = HashRefreshToken(rawRefreshToken);
        var now = DateTime.UtcNow;

        var storedToken = await _db.RefreshTokens
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Include(rt => rt.User)
                .ThenInclude(u => u.Ward)
                    .ThenInclude(w => w!.Province)
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

        if (storedToken is null)
        {
            throw new UnauthorizedAccessException(InvalidRefreshTokenMessage);
        }

        await using var transaction = await _db.Database.BeginTransactionAsync(cancellationToken);

        var updated = await _db.RefreshTokens
            .Where(rt => rt.Id == storedToken.Id && rt.RevokedAt == null && rt.ExpiresAt > now)
            .ExecuteUpdateAsync(s => s.SetProperty(rt => rt.RevokedAt, now), cancellationToken);

        if (updated == 0)
        {
            var isRevoked = storedToken.RevokedAt.HasValue ||
                            await _db.RefreshTokens
                                .AsNoTracking()
                                .AnyAsync(rt => rt.Id == storedToken.Id && rt.RevokedAt != null, cancellationToken);

            if (isRevoked)
            {
                // Reuse of a revoked token detected: revoke all active sessions for this user.
                await _db.RefreshTokens
                    .Where(rt => rt.UserId == storedToken.UserId && rt.RevokedAt == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(rt => rt.RevokedAt, now), cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            else
            {
                await transaction.RollbackAsync(cancellationToken);
            }

            throw new UnauthorizedAccessException(InvalidRefreshTokenMessage);
        }

        if (storedToken.User is null || storedToken.User.IsDeleted || !storedToken.User.IsActive)
        {
            await transaction.CommitAsync(cancellationToken);
            throw new UnauthorizedAccessException(InvalidRefreshTokenMessage);
        }

        var (accessToken, accessExpiresAt) = GenerateAccessToken(storedToken.User, now);
        var (newRawRefreshToken, refreshExpiresAt) = CreateAndAddRefreshToken(storedToken.UserId, now);

        await _db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return new AuthTokensResult
        {
            AccessToken = accessToken,
            AccessTokenExpiresAt = accessExpiresAt,
            RefreshToken = newRawRefreshToken,
            RefreshTokenExpiresAt = refreshExpiresAt,
            User = MapToProfileDto(storedToken.User)
        };
    }

    public async Task LogoutAsync(string? rawRefreshToken, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
        {
            return;
        }

        var tokenHash = HashRefreshToken(rawRefreshToken);
        var storedToken = await _db.RefreshTokens
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash && rt.RevokedAt == null, cancellationToken);

        if (storedToken is not null)
        {
            storedToken.RevokedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task<UserProfileDto> GetProfileAsync(int userId, CancellationToken cancellationToken = default)
    {
        var user = await _db.Users
            .AsNoTracking()
            .Include(u => u.Ward)
                .ThenInclude(w => w!.Province)
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

        if (user is null)
        {
            throw new NotFoundException("Không tìm thấy người dùng.");
        }

        return MapToProfileDto(user);
    }

    public async Task<UserProfileDto> UpdateProfileAsync(
        int userId,
        UpdateProfileRequest request,
        CancellationToken cancellationToken = default)
    {
        var user = await _db.Users
            .Include(u => u.Ward)
                .ThenInclude(w => w!.Province)
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

        if (user is null)
        {
            throw new NotFoundException("Không tìm thấy người dùng.");
        }

        await EnsureWardExistsAsync(request.WardId, cancellationToken);

        user.FullName = request.FullName.Trim();
        user.Phone = request.Phone.Trim();
        user.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        user.AvatarUrl = string.IsNullOrWhiteSpace(request.AvatarUrl) ? null : request.AvatarUrl.Trim();
        user.Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();
        user.WardId = request.WardId;
        user.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);

        return await GetProfileAsync(userId, cancellationToken);
    }

    public async Task ChangePasswordAsync(
        int userId,
        ChangePasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        var user = await _db.Users
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

        if (user is null)
        {
            throw new NotFoundException("Không tìm thấy người dùng.");
        }

        if (!BCrypt.Net.BCrypt.Verify(request.CurrentPassword, user.PasswordHash))
        {
            throw new BusinessRuleException("Mật khẩu hiện tại không chính xác.");
        }

        var now = DateTime.UtcNow;
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword, BcryptWorkFactor);
        user.UpdatedAt = now;

        await RevokeAllUserRefreshTokensAsync(userId, now, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
    }

    private (string Token, DateTime ExpiresAt) GenerateAccessToken(User user, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(_jwtSettings.SecretKey) ||
            Encoding.UTF8.GetByteCount(_jwtSettings.SecretKey) < 32)
        {
            throw new InvalidOperationException("Jwt:SecretKey phải được cấu hình với độ dài tối thiểu 32 bytes.");
        }

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwtSettings.SecretKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var expiresAt = now.AddMinutes(_jwtSettings.AccessTokenMinutes);

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.Username),
            new Claim(ClaimTypes.Role, user.Role.ToString()),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var jwt = new JwtSecurityToken(
            issuer: _jwtSettings.Issuer,
            audience: _jwtSettings.Audience,
            claims: claims,
            notBefore: now,
            expires: expiresAt,
            signingCredentials: credentials);

        var token = new JwtSecurityTokenHandler().WriteToken(jwt);
        return (token, expiresAt);
    }

    private (string RawToken, DateTime ExpiresAt) CreateAndAddRefreshToken(int userId, DateTime now)
    {
        var randomBytes = RandomNumberGenerator.GetBytes(64);
        var rawToken = Convert.ToBase64String(randomBytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');

        var expiresAt = now.AddDays(_jwtSettings.RefreshTokenDays);

        _db.RefreshTokens.Add(new RefreshToken
        {
            UserId = userId,
            TokenHash = HashRefreshToken(rawToken),
            ExpiresAt = expiresAt,
            CreatedAt = now
        });

        return (rawToken, expiresAt);
    }

    private async Task RevokeAllUserRefreshTokensAsync(int userId, DateTime now, CancellationToken cancellationToken)
    {
        var activeTokens = await _db.RefreshTokens
            .Where(rt => rt.UserId == userId && rt.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = now;
        }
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

    private static string HashRefreshToken(string rawToken)
    {
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(hashBytes).ToLowerInvariant();
    }

    private static UserProfileDto MapToProfileDto(User user) => new()
    {
        Id = user.Id,
        Username = user.Username,
        FullName = user.FullName,
        Phone = user.Phone,
        Email = user.Email,
        AvatarUrl = user.AvatarUrl,
        Role = user.Role.ToString(),
        Address = user.Address,
        WardId = user.WardId,
        WardName = user.Ward?.Name,
        ProvinceId = user.Ward?.ProvinceId,
        ProvinceName = user.Ward?.Province?.Name,
        IsActive = user.IsActive,
        CreatedAt = user.CreatedAt
    };
}
