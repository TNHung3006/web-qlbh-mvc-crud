using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Tests.Fixtures;

namespace ShopGiaiKhat.Tests.Auth;

public class AuthAndRbacTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public AuthAndRbacTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private HttpClient CreateClientWithCookies() =>
        _factory.CreateClient(new()
        {
            AllowAutoRedirect = false,
            HandleCookies = true
        });

    private async Task<string> RegisterUniqueCustomerAsync(HttpClient client, string prefix = "cust")
    {
        var username = $"{prefix}_{Guid.NewGuid():N}"[..20];
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            username,
            password = "Password@123",
            fullName = $"Khách Hàng {prefix}",
            phone = "0912345678",
            email = $"{username}@example.com",
            address = "123 Lê Lợi"
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var body = await response.Content.ReadAsStringAsync();
        body.Should().NotContainEquivalentOf("passwordHash");
        return username;
    }

    [Fact]
    public async Task Register_CreatesCustomerWithoutPasswordHash_AndRejectsDuplicateUsername()
    {
        using var client = CreateClientWithCookies();
        var username = await RegisterUniqueCustomerAsync(client, "reg");

        using (var db = _factory.CreateDbContext())
        {
            var user = await db.Users.SingleAsync(u => u.Username == username);
            user.Role.Should().Be(UserRole.Customer);
            user.IsActive.Should().BeTrue();
            user.PasswordHash.Should().NotBe("Password@123");
            BCrypt.Net.BCrypt.Verify("Password@123", user.PasswordHash).Should().BeTrue();
        }

        // Duplicate username (even with different casing) must return 409 Conflict
        var dupResponse = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            username = username.ToUpperInvariant(),
            password = "Password@123",
            fullName = "Duplicate User",
            phone = "0911111111"
        });

        dupResponse.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task Login_SetsHttpOnlySameSiteLaxCookies_AndDoesNotLeakPasswordHash()
    {
        using var client = CreateClientWithCookies();

        var response = await AuthTestHelper.LoginAsAsync(client, "admin", "Admin@123");
        var body = await response.Content.ReadAsStringAsync();

        body.Should().NotContainEquivalentOf("passwordHash");

        using var doc = JsonDocument.Parse(body);
        doc.RootElement.GetProperty("success").GetBoolean().Should().BeTrue();
        var data = doc.RootElement.GetProperty("data");
        data.GetProperty("username").GetString().Should().Be("admin");
        data.GetProperty("role").GetString().Should().Be("Admin");
        data.TryGetProperty("passwordHash", out _).Should().BeFalse();

        var accessCookieHeader = AuthTestHelper.GetSetCookieHeader(response, AuthTestHelper.AccessTokenCookieName);
        var refreshCookieHeader = AuthTestHelper.GetSetCookieHeader(response, AuthTestHelper.RefreshTokenCookieName);

        accessCookieHeader.Should().NotBeNullOrWhiteSpace();
        accessCookieHeader!.ToLowerInvariant().Should().Contain("httponly");
        accessCookieHeader.ToLowerInvariant().Should().Contain("samesite=lax");
        accessCookieHeader.ToLowerInvariant().Should().Contain("path=/");

        refreshCookieHeader.Should().NotBeNullOrWhiteSpace();
        refreshCookieHeader!.ToLowerInvariant().Should().Contain("httponly");
        refreshCookieHeader.ToLowerInvariant().Should().Contain("samesite=lax");
        refreshCookieHeader.ToLowerInvariant().Should().Contain("path=/api/v1/auth");

        // Verify refresh token is stored hashed (SHA-256), never plaintext
        var rawRefreshToken = AuthTestHelper.ExtractCookieValue(response, AuthTestHelper.RefreshTokenCookieName);
        rawRefreshToken.Should().NotBeNullOrWhiteSpace();
        using var db = _factory.CreateDbContext();
        var plaintextStored = await db.RefreshTokens.AnyAsync(t => t.TokenHash == rawRefreshToken);
        plaintextStored.Should().BeFalse();
    }

    [Fact]
    public async Task Login_WithInvalidPassword_Returns401()
    {
        using var client = CreateClientWithCookies();

        var response = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            username = "admin",
            password = "WrongPassword!"
        });

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Refresh_RotatesTokens_AndRejectsReuseOfOldToken()
    {
        using var client = CreateClientWithCookies();
        var loginResp = await AuthTestHelper.LoginAsAsync(client, "khach1", "Customer@123");
        var oldRefreshToken = AuthTestHelper.ExtractCookieValue(loginResp, AuthTestHelper.RefreshTokenCookieName);
        oldRefreshToken.Should().NotBeNullOrWhiteSpace();

        // Rotate using cookie automatically sent by client
        var refreshResp = await client.PostAsync("/api/v1/auth/refresh", null);
        refreshResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var newRefreshToken = AuthTestHelper.ExtractCookieValue(refreshResp, AuthTestHelper.RefreshTokenCookieName);
        newRefreshToken.Should().NotBeNullOrWhiteSpace();
        newRefreshToken.Should().NotBe(oldRefreshToken);

        // Reuse the old (revoked) refresh token on a fresh client -> MUST return 401
        using var attackerClient = _factory.CreateClient(new()
        {
            AllowAutoRedirect = false,
            HandleCookies = false
        });
        var reuseRequest = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh");
        reuseRequest.Headers.Add("Cookie", $"{AuthTestHelper.RefreshTokenCookieName}={Uri.EscapeDataString(oldRefreshToken!)}");
        var reuseResp = await attackerClient.SendAsync(reuseRequest);

        reuseResp.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // Also test body fallback reuse rejection
        var bodyReuseResp = await attackerClient.PostAsJsonAsync("/api/v1/auth/refresh", new
        {
            refreshToken = oldRefreshToken
        });
        bodyReuseResp.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // Reuse detection must also have revoked the rotated newRefreshToken
        var newTokenReuseRequest = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh");
        newTokenReuseRequest.Headers.Add("Cookie", $"{AuthTestHelper.RefreshTokenCookieName}={Uri.EscapeDataString(newRefreshToken!)}");
        var newTokenResp = await attackerClient.SendAsync(newTokenReuseRequest);
        newTokenResp.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Logout_RevokesRefreshToken_AndClearsCookies()
    {
        using var client = CreateClientWithCookies();
        var loginResp = await AuthTestHelper.LoginAsAsync(client, "khach1", "Customer@123");
        var refreshToken = AuthTestHelper.ExtractCookieValue(loginResp, AuthTestHelper.RefreshTokenCookieName);
        refreshToken.Should().NotBeNullOrWhiteSpace();

        var logoutResp = await AuthTestHelper.LogoutAsync(client);
        logoutResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var clearedAccessCookie = AuthTestHelper.GetSetCookieHeader(logoutResp, AuthTestHelper.AccessTokenCookieName);
        var clearedRefreshCookie = AuthTestHelper.GetSetCookieHeader(logoutResp, AuthTestHelper.RefreshTokenCookieName);

        clearedAccessCookie.Should().NotBeNullOrWhiteSpace();
        clearedAccessCookie!.Should().StartWith($"{AuthTestHelper.AccessTokenCookieName}=;");
        clearedAccessCookie!.ToLowerInvariant().Should().Contain("expires=thu, 01 jan 1970");
        clearedAccessCookie!.ToLowerInvariant().Should().Contain("path=/");

        clearedRefreshCookie.Should().NotBeNullOrWhiteSpace();
        clearedRefreshCookie!.Should().StartWith($"{AuthTestHelper.RefreshTokenCookieName}=;");
        clearedRefreshCookie!.ToLowerInvariant().Should().Contain("expires=thu, 01 jan 1970");
        clearedRefreshCookie!.ToLowerInvariant().Should().Contain("path=/api/v1/auth");

        // Verify refresh token can no longer be used
        using var freshClient = _factory.CreateClient(new()
        {
            AllowAutoRedirect = false,
            HandleCookies = false
        });
        var refreshAfterLogout = await freshClient.PostAsJsonAsync("/api/v1/auth/refresh", new
        {
            refreshToken
        });
        refreshAfterLogout.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task BearerHeader_IsAccepted_WhenPresent()
    {
        using var cookieClient = CreateClientWithCookies();
        var loginResp = await AuthTestHelper.LoginAsAsync(cookieClient, "admin", "Admin@123");
        var accessToken = AuthTestHelper.ExtractCookieValue(loginResp, AuthTestHelper.AccessTokenCookieName);
        accessToken.Should().NotBeNullOrWhiteSpace();

        using var bearerClient = _factory.CreateClient(new()
        {
            AllowAutoRedirect = false,
            HandleCookies = false
        });
        bearerClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);

        var meResp = await bearerClient.GetAsync("/api/v1/auth/me");
        meResp.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task UpdateProfile_PreventsIdorAndRoleEscalation()
    {
        using var clientA = CreateClientWithCookies();
        using var clientB = CreateClientWithCookies();

        var usernameA = await RegisterUniqueCustomerAsync(clientA, "custa");
        var usernameB = await RegisterUniqueCustomerAsync(clientB, "custb");

        int userIdA, userIdB;
        string originalNameB;
        using (var db = _factory.CreateDbContext())
        {
            var userA = await db.Users.SingleAsync(u => u.Username == usernameA);
            var userB = await db.Users.SingleAsync(u => u.Username == usernameB);
            userIdA = userA.Id;
            userIdB = userB.Id;
            originalNameB = userB.FullName;
        }

        await AuthTestHelper.LoginAsAsync(clientA, usernameA, "Password@123");

        // Customer A tries to tamper with Customer B's ID and escalate Role to Admin
        var updateResp = await clientA.PutAsJsonAsync("/api/v1/auth/profile", new
        {
            id = userIdB,
            role = "Admin",
            isActive = false,
            fullName = "Customer A Hacked Name",
            phone = "0988888888",
            email = "updated_a@example.com",
            address = "999 Nguyễn Huệ"
        });

        updateResp.StatusCode.Should().Be(HttpStatusCode.OK);

        using (var db = _factory.CreateDbContext())
        {
            var userA = await db.Users.SingleAsync(u => u.Id == userIdA);
            var userB = await db.Users.SingleAsync(u => u.Id == userIdB);

            userA.FullName.Should().Be("Customer A Hacked Name");
            userA.Phone.Should().Be("0988888888");
            userA.Role.Should().Be(UserRole.Customer);
            userA.IsActive.Should().BeTrue();

            userB.FullName.Should().Be(originalNameB);
            userB.Role.Should().Be(UserRole.Customer);
        }
    }

    [Fact]
    public async Task ChangePassword_Succeeds_AndAllowsLoginWithNewPassword()
    {
        using var client = CreateClientWithCookies();
        var username = await RegisterUniqueCustomerAsync(client, "pwd");
        await AuthTestHelper.LoginAsAsync(client, username, "Password@123");

        var wrongCurrentResp = await client.PutAsJsonAsync("/api/v1/auth/change-password", new
        {
            currentPassword = "WrongCurrent@1",
            newPassword = "NewPassword@456"
        });
        wrongCurrentResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var okResp = await client.PutAsJsonAsync("/api/v1/auth/change-password", new
        {
            currentPassword = "Password@123",
            newPassword = "NewPassword@456"
        });
        okResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // Old password rejected, new password accepted
        using var newClient = CreateClientWithCookies();
        var oldLogin = await newClient.PostAsJsonAsync("/api/v1/auth/login", new
        {
            username,
            password = "Password@123"
        });
        oldLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        await AuthTestHelper.LoginAsAsync(newClient, username, "NewPassword@456");
    }

    [Fact]
    public async Task AdminStaff_UnauthenticatedReturns401_CustomerAndCashierReturn403_AdminReturns200()
    {
        // Unauthenticated -> 401
        using var anonClient = CreateClientWithCookies();
        (await anonClient.GetAsync("/api/v1/admin/staff")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await anonClient.GetAsync("/api/v1/admin/customers")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await anonClient.GetAsync("/api/v1/auth/me")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        // Customer -> 403 on staff & customers
        using var customerClient = CreateClientWithCookies();
        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");
        (await customerClient.GetAsync("/api/v1/admin/staff")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await customerClient.GetAsync("/api/v1/admin/customers")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Warehouse -> 403 on both staff & customers
        using var warehouseClient = CreateClientWithCookies();
        await AuthTestHelper.LoginAsAsync(warehouseClient, "kho1", "Staff@123");
        (await warehouseClient.GetAsync("/api/v1/admin/staff")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await warehouseClient.GetAsync("/api/v1/admin/customers")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // Cashier -> 403 on staff, 200 on customers
        using var cashierClient = CreateClientWithCookies();
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");
        (await cashierClient.GetAsync("/api/v1/admin/staff")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        var cashierCustomersResp = await cashierClient.GetAsync("/api/v1/admin/customers?page=1&pageSize=10");
        cashierCustomersResp.StatusCode.Should().Be(HttpStatusCode.OK);
        (await cashierCustomersResp.Content.ReadAsStringAsync()).Should().NotContainEquivalentOf("passwordHash");

        // Admin -> 200 on both
        using var adminClient = CreateClientWithCookies();
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");
        var adminStaffResp = await adminClient.GetAsync("/api/v1/admin/staff?page=1&pageSize=10");
        adminStaffResp.StatusCode.Should().Be(HttpStatusCode.OK);
        (await adminStaffResp.Content.ReadAsStringAsync()).Should().NotContainEquivalentOf("passwordHash");

        var adminCustomersResp = await adminClient.GetAsync("/api/v1/admin/customers?page=1&pageSize=10");
        adminCustomersResp.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task AdminStaff_CrudAndSelfOrLastAdminDeleteGuards()
    {
        using var adminClient = CreateClientWithCookies();
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");

        int adminId;
        using (var db = _factory.CreateDbContext())
        {
            adminId = (await db.Users.SingleAsync(u => u.Username == "admin")).Id;
        }

        // Cannot delete self
        var selfDeleteResp = await adminClient.DeleteAsync($"/api/v1/admin/staff/{adminId}");
        selfDeleteResp.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Create staff
        var staffUsername = $"staff_{Guid.NewGuid():N}"[..18];
        var createResp = await adminClient.PostAsJsonAsync("/api/v1/admin/staff", new
        {
            username = staffUsername,
            password = "Staff@123",
            fullName = "Nhân Viên Mới",
            phone = "0905555666",
            email = $"{staffUsername}@shopgiaikhat.vn",
            role = "Cashier"
        });
        createResp.StatusCode.Should().Be(HttpStatusCode.Created);

        using var createdDoc = await AuthTestHelper.ReadJsonAsync(createResp);
        var createdId = createdDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();
        (await createResp.Content.ReadAsStringAsync()).Should().NotContainEquivalentOf("passwordHash");

        // Update staff
        var updateResp = await adminClient.PutAsJsonAsync($"/api/v1/admin/staff/{createdId}", new
        {
            fullName = "Nhân Viên Đã Sửa",
            phone = "0905555777",
            email = $"{staffUsername}@shopgiaikhat.vn",
            role = "Warehouse",
            isActive = true
        });
        updateResp.StatusCode.Should().Be(HttpStatusCode.OK);

        // Soft delete staff
        var deleteResp = await adminClient.DeleteAsync($"/api/v1/admin/staff/{createdId}");
        deleteResp.StatusCode.Should().Be(HttpStatusCode.OK);

        using (var db = _factory.CreateDbContext())
        {
            var deleted = await db.Users.IgnoreQueryFilters().SingleAsync(u => u.Id == createdId);
            deleted.IsDeleted.Should().BeTrue();
            deleted.IsActive.Should().BeFalse();
        }
    }
}
