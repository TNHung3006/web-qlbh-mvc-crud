using ShopGiaiKhat.Api.DTOs.Auth;

namespace ShopGiaiKhat.Api.Services.Auth;

public interface IAuthService
{
    Task<UserProfileDto> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default);
    Task<AuthTokensResult> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default);
    Task<AuthTokensResult> RefreshAsync(string rawRefreshToken, CancellationToken cancellationToken = default);
    Task LogoutAsync(string? rawRefreshToken, CancellationToken cancellationToken = default);
    Task<UserProfileDto> GetProfileAsync(int userId, CancellationToken cancellationToken = default);
    Task<UserProfileDto> UpdateProfileAsync(int userId, UpdateProfileRequest request, CancellationToken cancellationToken = default);
    Task ChangePasswordAsync(int userId, ChangePasswordRequest request, CancellationToken cancellationToken = default);
}
