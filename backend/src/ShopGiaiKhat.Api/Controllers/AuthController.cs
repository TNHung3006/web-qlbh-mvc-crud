using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Configurations;
using ShopGiaiKhat.Api.DTOs.Auth;
using ShopGiaiKhat.Api.Services.Auth;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/auth")]
public sealed class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly IHostEnvironment _environment;

    public AuthController(IAuthService authService, IHostEnvironment environment)
    {
        _authService = authService;
        _environment = environment;
    }

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<UserProfileDto>>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var profile = await _authService.RegisterAsync(request, cancellationToken);
        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<UserProfileDto>.Ok(profile, "Đăng ký tài khoản thành công."));
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<UserProfileDto>>> Login(
        [FromBody] LoginRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _authService.LoginAsync(request, cancellationToken);
        SetAuthCookies(result);
        return Ok(ApiResponse<UserProfileDto>.Ok(result.User, "Đăng nhập thành công."));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<UserProfileDto>>> Refresh(
        [FromBody(EmptyBodyBehavior = Microsoft.AspNetCore.Mvc.ModelBinding.EmptyBodyBehavior.Allow)] RefreshTokenRequest? request,
        CancellationToken cancellationToken)
    {
        var rawRefreshToken = ResolveRefreshToken(request);
        var result = await _authService.RefreshAsync(rawRefreshToken ?? string.Empty, cancellationToken);
        SetAuthCookies(result);
        return Ok(ApiResponse<UserProfileDto>.Ok(result.User, "Làm mới phiên đăng nhập thành công."));
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object?>>> Logout(
        [FromBody(EmptyBodyBehavior = Microsoft.AspNetCore.Mvc.ModelBinding.EmptyBodyBehavior.Allow)] RefreshTokenRequest? request,
        CancellationToken cancellationToken)
    {
        var rawRefreshToken = ResolveRefreshToken(request);
        await _authService.LogoutAsync(rawRefreshToken, cancellationToken);
        ClearAuthCookies();
        return Ok(ApiResponse<object?>.Ok(null, "Đăng xuất thành công."));
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<UserProfileDto>>> Me(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        var profile = await _authService.GetProfileAsync(userId, cancellationToken);
        return Ok(ApiResponse<UserProfileDto>.Ok(profile));
    }

    [HttpPut("profile")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<UserProfileDto>>> UpdateProfile(
        [FromBody] UpdateProfileRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        var profile = await _authService.UpdateProfileAsync(userId, request, cancellationToken);
        return Ok(ApiResponse<UserProfileDto>.Ok(profile, "Cập nhật hồ sơ thành công."));
    }

    [HttpPut("change-password")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<object?>>> ChangePassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        await _authService.ChangePasswordAsync(userId, request, cancellationToken);
        ClearAuthCookies();
        return Ok(ApiResponse<object?>.Ok(null, "Đổi mật khẩu thành công. Vui lòng đăng nhập lại."));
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

    private string? ResolveRefreshToken(RefreshTokenRequest? request)
    {
        if (Request.Cookies.TryGetValue(JwtSettings.RefreshTokenCookieName, out var cookieToken) &&
            !string.IsNullOrWhiteSpace(cookieToken))
        {
            return cookieToken;
        }

        return string.IsNullOrWhiteSpace(request?.RefreshToken) ? null : request.RefreshToken.Trim();
    }

    private bool UseSecureCookies =>
        !_environment.IsDevelopment() && !_environment.IsEnvironment("Testing");

    private void SetAuthCookies(AuthTokensResult result)
    {
        Response.Cookies.Append(
            JwtSettings.AccessTokenCookieName,
            result.AccessToken,
            new CookieOptions
            {
                HttpOnly = true,
                SameSite = SameSiteMode.Lax,
                Secure = UseSecureCookies,
                Path = "/",
                Expires = result.AccessTokenExpiresAt
            });

        Response.Cookies.Append(
            JwtSettings.RefreshTokenCookieName,
            result.RefreshToken,
            new CookieOptions
            {
                HttpOnly = true,
                SameSite = SameSiteMode.Lax,
                Secure = UseSecureCookies,
                Path = JwtSettings.RefreshTokenCookiePath,
                Expires = result.RefreshTokenExpiresAt
            });
    }

    private void ClearAuthCookies()
    {
        Response.Cookies.Delete(
            JwtSettings.AccessTokenCookieName,
            new CookieOptions
            {
                HttpOnly = true,
                SameSite = SameSiteMode.Lax,
                Secure = UseSecureCookies,
                Path = "/"
            });

        Response.Cookies.Delete(
            JwtSettings.RefreshTokenCookieName,
            new CookieOptions
            {
                HttpOnly = true,
                SameSite = SameSiteMode.Lax,
                Secure = UseSecureCookies,
                Path = JwtSettings.RefreshTokenCookiePath
            });
    }
}
