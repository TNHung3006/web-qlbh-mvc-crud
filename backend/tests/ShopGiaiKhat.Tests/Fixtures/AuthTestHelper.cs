using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;

namespace ShopGiaiKhat.Tests.Fixtures;

public static class AuthTestHelper
{
    public const string AccessTokenCookieName = "access_token";
    public const string RefreshTokenCookieName = "refresh_token";

    public static async Task<HttpResponseMessage> LoginAsAsync(
        HttpClient client,
        string username,
        string password)
    {
        var response = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            username,
            password
        });

        response.StatusCode.Should().Be(
            HttpStatusCode.OK,
            $"expected login as '{username}' to succeed");

        return response;
    }

    public static async Task<HttpResponseMessage> LogoutAsync(HttpClient client)
    {
        return await client.PostAsync("/api/v1/auth/logout", null);
    }

    public static string? GetSetCookieHeader(HttpResponseMessage response, string cookieName)
    {
        if (!response.Headers.TryGetValues("Set-Cookie", out var setCookies))
        {
            return null;
        }

        return setCookies.FirstOrDefault(h =>
            h.StartsWith($"{cookieName}=", StringComparison.OrdinalIgnoreCase));
    }

    public static string? ExtractCookieValue(HttpResponseMessage response, string cookieName)
    {
        var header = GetSetCookieHeader(response, cookieName);
        if (header is null)
        {
            return null;
        }

        var firstPart = header.Split(';', 2)[0];
        var eqIdx = firstPart.IndexOf('=');
        return eqIdx < 0 ? null : Uri.UnescapeDataString(firstPart[(eqIdx + 1)..]);
    }

    public static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return JsonDocument.Parse(body);
    }
}
