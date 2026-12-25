namespace ShopGiaiKhat.Api.Configurations;

public sealed class JwtSettings
{
    public const string SectionName = "Jwt";
    public const string AccessTokenCookieName = "access_token";
    public const string RefreshTokenCookieName = "refresh_token";
    public const string RefreshTokenCookiePath = "/api/v1/auth";

    public string SecretKey { get; set; } = string.Empty;
    public string Issuer { get; set; } = "ShopGiaiKhat";
    public string Audience { get; set; } = "ShopGiaiKhat.Client";
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 7;
}
