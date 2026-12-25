using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Tests.Fixtures;

namespace ShopGiaiKhat.Tests.Catalog;

public class ProductsAndUploadTests : IClassFixture<CustomWebApplicationFactory>, IDisposable
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly List<string> _createdUploadFiles = new();

    // Minimal valid magic byte headers
    private static readonly byte[] ValidPngBytes =
    [
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
        0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
        0xDE
    ];

    private static readonly byte[] ValidJpegBytes =
    [
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46,
        0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
        0x00, 0x48, 0x00, 0x00, 0xFF, 0xD9
    ];

    private static readonly byte[] ValidWebpBytes =
    [
        0x52, 0x49, 0x46, 0x46, // RIFF
        0x14, 0x00, 0x00, 0x00, // chunk size
        0x57, 0x45, 0x42, 0x50, // WEBP
        0x56, 0x50, 0x38, 0x20,
        0x08, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00
    ];

    public ProductsAndUploadTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private HttpClient CreateClient() =>
        _factory.CreateClient(new()
        {
            AllowAutoRedirect = false,
            HandleCookies = true
        });

    private string GetUploadsProductsDir()
    {
        var env = _factory.Services.GetRequiredService<IWebHostEnvironment>();
        var webRoot = string.IsNullOrWhiteSpace(env.WebRootPath)
            ? Path.Combine(env.ContentRootPath, "wwwroot")
            : env.WebRootPath;
        return Path.Combine(webRoot, "uploads", "products");
    }

    private void TrackUploadedUrl(string? imageUrl)
    {
        if (string.IsNullOrWhiteSpace(imageUrl))
        {
            return;
        }

        var fileName = Path.GetFileName(imageUrl.Replace('\\', '/'));
        if (!string.IsNullOrWhiteSpace(fileName))
        {
            _createdUploadFiles.Add(Path.Combine(GetUploadsProductsDir(), fileName));
        }
    }

    public void Dispose()
    {
        foreach (var path in _createdUploadFiles.Distinct())
        {
            try
            {
                if (File.Exists(path))
                {
                    File.Delete(path);
                }
            }
            catch
            {
                // Ignore cleanup errors in tests
            }
        }
    }

    private static MultipartFormDataContent BuildFileContent(byte[] bytes, string fileName, string contentType)
    {
        var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(bytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        form.Add(fileContent, "file", fileName);
        return form;
    }

    private async Task<(int CategoryId, int BrandId, int UnitId, int GroupId)> GetSeededIdsAsync()
    {
        using var db = _factory.CreateDbContext();
        var category = await db.Categories.FirstAsync();
        var brand = await db.Brands.FirstAsync();
        var unit = await db.Units.FirstAsync();
        return (category.Id, brand.Id, unit.Id, category.ProductGroupId);
    }

    private async Task<(int Id, string Slug, string Sku)> CreateProductViaApiAsync(
        HttpClient client,
        string name,
        decimal unitPrice = 15000m,
        decimal? salePrice = null,
        decimal costPrice = 9000m,
        int stockQuantity = 50,
        string status = "Active",
        int? categoryId = null,
        int? brandId = null,
        int? unitId = null,
        string? sku = null)
    {
        var seeded = await GetSeededIdsAsync();
        var actualSku = sku ?? $"TST-{Guid.NewGuid():N}"[..16].ToUpperInvariant();

        var response = await client.PostAsJsonAsync("/api/v1/products", new
        {
            sku = actualSku,
            name,
            description = "Mô tả sản phẩm test",
            unitPrice,
            salePrice,
            costPrice,
            stockQuantity,
            lowStockThreshold = 15,
            status,
            categoryId = categoryId ?? seeded.CategoryId,
            brandId = brandId ?? seeded.BrandId,
            unitId = unitId ?? seeded.UnitId
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        using var doc = await AuthTestHelper.ReadJsonAsync(response);
        var data = doc.RootElement.GetProperty("data");
        return (
            data.GetProperty("id").GetInt32(),
            data.GetProperty("slug").GetString()!,
            data.GetProperty("sku").GetString()!
        );
    }

    [Fact]
    public async Task GeographyEndpoints_ReturnOrderedProvincesAndWards_And404ForUnknownProvince()
    {
        using var client = CreateClient();

        var provRes = await client.GetAsync("/api/v1/geography/provinces");
        provRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var provDoc = await AuthTestHelper.ReadJsonAsync(provRes);
        var provinces = provDoc.RootElement.GetProperty("data").EnumerateArray().ToList();
        provinces.Should().NotBeEmpty();

        var provinceNames = provinces.Select(p => p.GetProperty("name").GetString()!).ToList();
        provinceNames.Should().BeInAscendingOrder();

        var firstProvinceId = provinces[0].GetProperty("id").GetInt32();
        var wardsRes = await client.GetAsync($"/api/v1/geography/provinces/{firstProvinceId}/wards");
        wardsRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var wardsDoc = await AuthTestHelper.ReadJsonAsync(wardsRes);
        var wards = wardsDoc.RootElement.GetProperty("data").EnumerateArray().ToList();
        wards.Should().NotBeEmpty();
        wards.Select(w => w.GetProperty("name").GetString()!).Should().BeInAscendingOrder();

        var missingRes = await client.GetAsync("/api/v1/geography/provinces/999999/wards");
        missingRes.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task CatalogEndpoints_EnforceRbac_PreventReferencedDeleteWith409_AndSoftDeleteSuppliers()
    {
        using var publicClient = CreateClient();
        using var cashierClient = CreateClient();
        using var warehouseClient = CreateClient();

        // Public GET lookups succeed
        (await publicClient.GetAsync("/api/v1/catalog/countries")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await publicClient.GetAsync("/api/v1/catalog/groups")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await publicClient.GetAsync("/api/v1/catalog/categories")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await publicClient.GetAsync("/api/v1/catalog/brands")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await publicClient.GetAsync("/api/v1/catalog/units")).StatusCode.Should().Be(HttpStatusCode.OK);

        // Suppliers restricted to Admin/Warehouse
        (await publicClient.GetAsync("/api/v1/catalog/suppliers")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");
        (await cashierClient.GetAsync("/api/v1/catalog/suppliers")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await cashierClient.PostAsJsonAsync("/api/v1/catalog/units", new { name = "Chặn Thu Ngân" }))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        await AuthTestHelper.LoginAsAsync(warehouseClient, "kho1", "Staff@123");
        (await warehouseClient.GetAsync("/api/v1/catalog/suppliers")).StatusCode.Should().Be(HttpStatusCode.OK);

        // Referenced group/category/brand/unit delete returns 409 Conflict instead of 500
        var (categoryId, brandId, unitId, groupId) = await GetSeededIdsAsync();
        (await warehouseClient.DeleteAsync($"/api/v1/catalog/groups/{groupId}")).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await warehouseClient.DeleteAsync($"/api/v1/catalog/categories/{categoryId}")).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await warehouseClient.DeleteAsync($"/api/v1/catalog/brands/{brandId}")).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await warehouseClient.DeleteAsync($"/api/v1/catalog/units/{unitId}")).StatusCode.Should().Be(HttpStatusCode.Conflict);

        // Create and delete unreferenced unit
        var createUnitRes = await warehouseClient.PostAsJsonAsync("/api/v1/catalog/units", new { name = $"Lon test {Guid.NewGuid():N}"[..20] });
        createUnitRes.StatusCode.Should().Be(HttpStatusCode.Created);
        using var unitDoc = await AuthTestHelper.ReadJsonAsync(createUnitRes);
        var newUnitId = unitDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();
        (await warehouseClient.DeleteAsync($"/api/v1/catalog/units/{newUnitId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Create & soft-delete supplier
        var createSupRes = await warehouseClient.PostAsJsonAsync("/api/v1/catalog/suppliers", new
        {
            name = "NCC Test Soft Delete",
            phone = "0908887776",
            email = "ncctest@example.com",
            address = "123 Đường Test"
        });
        createSupRes.StatusCode.Should().Be(HttpStatusCode.Created);
        using var supDoc = await AuthTestHelper.ReadJsonAsync(createSupRes);
        var supId = supDoc.RootElement.GetProperty("data").GetProperty("id").GetInt32();

        var delSupRes = await warehouseClient.DeleteAsync($"/api/v1/catalog/suppliers/{supId}");
        delSupRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        (await warehouseClient.GetAsync($"/api/v1/catalog/suppliers/{supId}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        using var db = _factory.CreateDbContext();
        var deletedSup = await db.Suppliers.IgnoreQueryFilters().SingleAsync(s => s.Id == supId);
        deletedSup.IsDeleted.Should().BeTrue();
    }

    [Fact]
    public async Task Products_SupportFilteringSortingPagination_AndDetailWithRelatedProducts()
    {
        using var publicClient = CreateClient();
        using var adminClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");

        int colaCategoryId;
        int colaGroupId;
        int cocaBrandId;
        int unitId;
        using (var db = _factory.CreateDbContext())
        {
            var cat = await db.Categories.FirstAsync(c => c.Slug == "cola");
            colaCategoryId = cat.Id;
            colaGroupId = cat.ProductGroupId;
            cocaBrandId = (await db.Brands.FirstAsync(b => b.Name == "Coca-Cola")).Id;
            unitId = (await db.Units.FirstAsync()).Id;
        }

        // Filter by groupId, brandId, price range, onSaleOnly
        var filterUrl = $"/api/v1/products?groupId={colaGroupId}&brandId={cocaBrandId}&minPrice=5000&maxPrice=25000&onSaleOnly=true&page=1&pageSize=5";
        var filterRes = await publicClient.GetAsync(filterUrl);
        filterRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var filterDoc = await AuthTestHelper.ReadJsonAsync(filterRes);
        var paged = filterDoc.RootElement.GetProperty("data");
        paged.GetProperty("page").GetInt32().Should().Be(1);
        paged.GetProperty("pageSize").GetInt32().Should().Be(5);

        var filteredItems = paged.GetProperty("items").EnumerateArray().ToList();
        filteredItems.Should().NotBeEmpty();
        foreach (var item in filteredItems)
        {
            item.GetProperty("groupId").GetInt32().Should().Be(colaGroupId);
            item.GetProperty("brandId").GetInt32().Should().Be(cocaBrandId);
            item.GetProperty("salePrice").ValueKind.Should().NotBe(JsonValueKind.Null);
            var effectivePrice = item.GetProperty("salePrice").GetDecimal();
            effectivePrice.Should().BeInRange(5000m, 25000m);
        }

        // Verify price_asc uses effective price (SalePrice ?? UnitPrice)
        var ascRes = await publicClient.GetAsync("/api/v1/products?sort=price_asc&page=1&pageSize=50");
        ascRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var ascDoc = await AuthTestHelper.ReadJsonAsync(ascRes);
        var ascPrices = ascDoc.RootElement.GetProperty("data").GetProperty("items")
            .EnumerateArray()
            .Select(i => i.GetProperty("salePrice").ValueKind != JsonValueKind.Null
                ? i.GetProperty("salePrice").GetDecimal()
                : i.GetProperty("unitPrice").GetDecimal())
            .ToList();
        ascPrices.Should().NotBeEmpty();
        ascPrices.Should().BeInAscendingOrder();

        // Verify price_desc
        var descRes = await publicClient.GetAsync("/api/v1/products?sort=price_desc&page=1&pageSize=50");
        descRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var descDoc = await AuthTestHelper.ReadJsonAsync(descRes);
        var descPrices = descDoc.RootElement.GetProperty("data").GetProperty("items")
            .EnumerateArray()
            .Select(i => i.GetProperty("salePrice").ValueKind != JsonValueKind.Null
                ? i.GetProperty("salePrice").GetDecimal()
                : i.GetProperty("unitPrice").GetDecimal())
            .ToList();
        descPrices.Should().BeInDescendingOrder();

        // Verify best_selling sorts by completed SalesOrderItems quantity desc
        var bestProduct = await CreateProductViaApiAsync(adminClient, "Bán Chạy Nhất Test", categoryId: colaCategoryId, brandId: cocaBrandId, unitId: unitId);
        using (var db = _factory.CreateDbContext())
        {
            var prod = await db.Products.SingleAsync(p => p.Id == bestProduct.Id);
            var completedOrder = new SalesOrder
            {
                OrderCode = $"ORD-BEST-{Guid.NewGuid():N}"[..20],
                Channel = SalesChannel.POS,
                RecipientName = "Khách Test",
                RecipientPhone = "0900000000",
                Subtotal = 15000000m,
                TotalAmount = 15000000m,
                PaymentMethod = PaymentMethod.Cash,
                PaymentStatus = PaymentStatus.Paid,
                OrderStatus = OrderStatus.Completed,
                CompletedAt = DateTime.UtcNow,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            completedOrder.Items.Add(new SalesOrderItem
            {
                ProductId = prod.Id,
                ProductNameSnapshot = prod.Name,
                UnitNameSnapshot = "Lon",
                UnitPriceSnapshot = prod.UnitPrice,
                CostPriceSnapshot = prod.CostPrice,
                Quantity = 99999,
                LineTotal = 99999 * prod.UnitPrice
            });
            db.SalesOrders.Add(completedOrder);
            await db.SaveChangesAsync();
        }

        var bestRes = await publicClient.GetAsync("/api/v1/products?sort=best_selling&page=1&pageSize=3");
        bestRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var bestDoc = await AuthTestHelper.ReadJsonAsync(bestRes);
        var topItem = bestDoc.RootElement.GetProperty("data").GetProperty("items")[0];
        topItem.GetProperty("id").GetInt32().Should().Be(bestProduct.Id);

        // Create 4 more products in same category to verify relatedProducts cap (max 4, excludes self)
        for (var i = 0; i < 4; i++)
        {
            await CreateProductViaApiAsync(adminClient, $"Related Cola {Guid.NewGuid():N}"[..24], categoryId: colaCategoryId, brandId: cocaBrandId, unitId: unitId);
        }

        var detailRes = await publicClient.GetAsync($"/api/v1/products/{bestProduct.Slug}");
        detailRes.StatusCode.Should().Be(HttpStatusCode.OK);
        using var detailDoc = await AuthTestHelper.ReadJsonAsync(detailRes);
        var detailData = detailDoc.RootElement.GetProperty("data");
        detailData.GetProperty("slug").GetString().Should().Be(bestProduct.Slug);
        var related = detailData.GetProperty("relatedProducts").EnumerateArray().ToList();
        related.Count.Should().Be(4);
        related.Select(r => r.GetProperty("id").GetInt32()).Should().NotContain(bestProduct.Id);
        related.All(r => r.GetProperty("categoryId").GetInt32() == colaCategoryId).Should().BeTrue();
    }

    [Fact]
    public async Task Products_HideCostPriceFromPublicCustomerAndCashier_ButExposeToAdminAndWarehouse()
    {
        using var publicClient = CreateClient();
        using var customerClient = CreateClient();
        using var cashierClient = CreateClient();
        using var adminClient = CreateClient();
        using var warehouseClient = CreateClient();

        await AuthTestHelper.LoginAsAsync(customerClient, "khach1", "Customer@123");
        await AuthTestHelper.LoginAsAsync(cashierClient, "thungan1", "Staff@123");
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");
        await AuthTestHelper.LoginAsAsync(warehouseClient, "kho1", "Staff@123");

        // Create an inactive product that should only show up on admin endpoints
        var inactive = await CreateProductViaApiAsync(adminClient, "Sản Phẩm Ngừng Bán Test", costPrice: 11223m, status: "Inactive");

        // Public, Customer, Cashier must NEVER receive costPrice or access admin endpoint
        foreach (var client in new[] { publicClient, customerClient, cashierClient })
        {
            var listRes = await client.GetAsync("/api/v1/products?pageSize=50");
            listRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var listBody = await listRes.Content.ReadAsStringAsync();
            listBody.Should().NotContainEquivalentOf("costPrice");
            listBody.Should().NotContainEquivalentOf("lowStockThreshold");
            listBody.Should().NotContain(inactive.Slug);

            var detailRes = await client.GetAsync($"/api/v1/products/{inactive.Slug}");
            detailRes.StatusCode.Should().Be(HttpStatusCode.NotFound);

            var adminListRes = await client.GetAsync("/api/v1/admin/products");
            if (ReferenceEquals(client, publicClient))
            {
                adminListRes.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
            }
            else
            {
                adminListRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);
            }
        }

        // Admin and Warehouse DO receive costPrice, lowStockThreshold, and inactive products
        foreach (var client in new[] { adminClient, warehouseClient })
        {
            var adminListRes = await client.GetAsync($"/api/v1/admin/products?search={Uri.EscapeDataString("Ngừng Bán Test")}");
            adminListRes.StatusCode.Should().Be(HttpStatusCode.OK);
            using var doc = await AuthTestHelper.ReadJsonAsync(adminListRes);
            var item = doc.RootElement.GetProperty("data").GetProperty("items")
                .EnumerateArray()
                .Single(x => x.GetProperty("id").GetInt32() == inactive.Id);

            item.GetProperty("costPrice").GetDecimal().Should().Be(11223m);
            item.GetProperty("lowStockThreshold").GetInt32().Should().Be(15);
            item.GetProperty("status").GetString().Should().Be("Inactive");

            var adminDetailRes = await client.GetAsync($"/api/v1/admin/products/{inactive.Id}");
            adminDetailRes.StatusCode.Should().Be(HttpStatusCode.OK);
            using var detailDoc = await AuthTestHelper.ReadJsonAsync(adminDetailRes);
            detailDoc.RootElement.GetProperty("data").GetProperty("costPrice").GetDecimal().Should().Be(11223m);
        }
    }

    [Fact]
    public async Task Products_ValidateSalePriceUniqueSku_AndAutoGenerateVietnameseUniqueSlug()
    {
        using var adminClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");
        var seeded = await GetSeededIdsAsync();

        // Invalid SalePrice >= UnitPrice
        var badSaleRes = await adminClient.PostAsJsonAsync("/api/v1/products", new
        {
            sku = $"BAD-{Guid.NewGuid():N}"[..16],
            name = "Giá Sale Sai",
            unitPrice = 10000m,
            salePrice = 10000m,
            costPrice = 6000m,
            stockQuantity = 10,
            categoryId = seeded.CategoryId,
            brandId = seeded.BrandId,
            unitId = seeded.UnitId
        });
        badSaleRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // Vietnamese slug generation & collision deduplication
        var vnName = $"Nước ép Đào đặc biệt {Guid.NewGuid():N}"[..28];
        var first = await CreateProductViaApiAsync(adminClient, vnName);
        first.Slug.Should().StartWith("nuoc-ep-dao-dac-biet-");
        first.Slug.Should().MatchRegex("^[a-z0-9-]+$");

        var second = await CreateProductViaApiAsync(adminClient, vnName);
        second.Slug.Should().Be($"{first.Slug}-2");

        // Duplicate SKU -> 409 Conflict
        var dupSkuRes = await adminClient.PostAsJsonAsync("/api/v1/products", new
        {
            sku = first.Sku,
            name = "Trùng SKU",
            unitPrice = 20000m,
            costPrice = 10000m,
            stockQuantity = 10,
            categoryId = seeded.CategoryId,
            brandId = seeded.BrandId,
            unitId = seeded.UnitId
        });
        dupSkuRes.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task ProductImageUpload_RejectsInvalidOrSpoofedFiles_AcceptsValidMagicBytes_AndPreventsPathTraversal()
    {
        using var warehouseClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(warehouseClient, "kho1", "Staff@123");

        var product = await CreateProductViaApiAsync(warehouseClient, "Upload Test Product");

        // Reject .svg
        using (var svgContent = BuildFileContent(Encoding.UTF8.GetBytes("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), "evil.svg", "image/svg+xml"))
        {
            var res = await warehouseClient.PostAsync($"/api/v1/products/{product.Id}/image", svgContent);
            res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }

        // Reject .exe
        using (var exeContent = BuildFileContent([0x4D, 0x5A, 0x90, 0x00], "malware.exe", "application/octet-stream"))
        {
            var res = await warehouseClient.PostAsync($"/api/v1/products/{product.Id}/image", exeContent);
            res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }

        // Reject spoofed .jpg containing plain text
        using (var spoofJpg = BuildFileContent(Encoding.UTF8.GetBytes("not really a jpeg image!"), "fake.jpg", "image/jpeg"))
        {
            var res = await warehouseClient.PostAsync($"/api/v1/products/{product.Id}/image", spoofJpg);
            res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }

        // Reject spoofed .png containing JPEG magic bytes
        using (var mismatchContent = BuildFileContent(ValidJpegBytes, "wrong.png", "image/png"))
        {
            var res = await warehouseClient.PostAsync($"/api/v1/products/{product.Id}/image", mismatchContent);
            res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }

        // Reject file > 5MB
        var oversized = new byte[5 * 1024 * 1024 + 1];
        Array.Copy(ValidPngBytes, oversized, ValidPngBytes.Length);
        using (var bigContent = BuildFileContent(oversized, "too-big.png", "image/png"))
        {
            var res = await warehouseClient.PostAsync($"/api/v1/products/{product.Id}/image", bigContent);
            res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }

        // Accept valid PNG and save under GUID filename
        string firstUrl;
        using (var pngContent = BuildFileContent(ValidPngBytes, "../../evil-name.png", "image/png"))
        {
            var res = await warehouseClient.PostAsync($"/api/v1/products/{product.Id}/image", pngContent);
            res.StatusCode.Should().Be(HttpStatusCode.OK, await res.Content.ReadAsStringAsync());
            using var doc = await AuthTestHelper.ReadJsonAsync(res);
            firstUrl = doc.RootElement.GetProperty("data").GetProperty("imageUrl").GetString()!;
            TrackUploadedUrl(firstUrl);

            firstUrl.Should().MatchRegex("^/uploads/products/[0-9a-f]{32}\\.png$");
            var savedPath = Path.Combine(GetUploadsProductsDir(), Path.GetFileName(firstUrl));
            File.Exists(savedPath).Should().BeTrue();
        }

        // Replace with valid JPEG -> old GUID file is deleted
        string secondUrl;
        using (var jpgContent = BuildFileContent(ValidJpegBytes, "photo.jpeg", "image/jpeg"))
        {
            var res = await warehouseClient.PostAsync($"/api/v1/products/{product.Id}/image", jpgContent);
            res.StatusCode.Should().Be(HttpStatusCode.OK);
            using var doc = await AuthTestHelper.ReadJsonAsync(res);
            secondUrl = doc.RootElement.GetProperty("data").GetProperty("imageUrl").GetString()!;
            TrackUploadedUrl(secondUrl);

            secondUrl.Should().MatchRegex("^/uploads/products/[0-9a-f]{32}\\.jpeg$");
            File.Exists(Path.Combine(GetUploadsProductsDir(), Path.GetFileName(firstUrl))).Should().BeFalse();
            File.Exists(Path.Combine(GetUploadsProductsDir(), Path.GetFileName(secondUrl))).Should().BeTrue();
        }

        // Simulate malicious traversal path in DB ImageUrl; replacing with WebP must NOT delete appsettings.json
        var env = _factory.Services.GetRequiredService<IWebHostEnvironment>();
        var appSettingsPath = Path.Combine(env.ContentRootPath, "appsettings.json");
        var appSettingsExistedBefore = File.Exists(appSettingsPath);
        appSettingsExistedBefore.Should().BeTrue();

        using (var db = _factory.CreateDbContext())
        {
            var entity = await db.Products.SingleAsync(p => p.Id == product.Id);
            entity.ImageUrl = "/uploads/products/../../../appsettings.json";
            await db.SaveChangesAsync();
        }

        using (var webpContent = BuildFileContent(ValidWebpBytes, "pic.webp", "image/webp"))
        {
            var res = await warehouseClient.PostAsync($"/api/v1/products/{product.Id}/image", webpContent);
            res.StatusCode.Should().Be(HttpStatusCode.OK);
            using var doc = await AuthTestHelper.ReadJsonAsync(res);
            var thirdUrl = doc.RootElement.GetProperty("data").GetProperty("imageUrl").GetString()!;
            TrackUploadedUrl(thirdUrl);
            thirdUrl.Should().MatchRegex("^/uploads/products/[0-9a-f]{32}\\.webp$");
        }

        File.Exists(appSettingsPath).Should().BeTrue();
    }

    [Fact]
    public async Task DeleteProduct_ReferencedInSalesOrderItems_PerformsSoftDeleteWith204()
    {
        using var adminClient = CreateClient();
        await AuthTestHelper.LoginAsAsync(adminClient, "admin", "Admin@123");

        var product = await CreateProductViaApiAsync(adminClient, "Sản Phẩm Đã Bán Test");

        using (var db = _factory.CreateDbContext())
        {
            var entity = await db.Products.SingleAsync(p => p.Id == product.Id);
            var order = new SalesOrder
            {
                OrderCode = $"ORD-DEL-{Guid.NewGuid():N}"[..20],
                Channel = SalesChannel.POS,
                RecipientName = "Khách Mua",
                RecipientPhone = "0901234567",
                Subtotal = entity.UnitPrice,
                TotalAmount = entity.UnitPrice,
                PaymentMethod = PaymentMethod.Cash,
                PaymentStatus = PaymentStatus.Paid,
                OrderStatus = OrderStatus.Completed,
                CompletedAt = DateTime.UtcNow,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            order.Items.Add(new SalesOrderItem
            {
                ProductId = entity.Id,
                ProductNameSnapshot = entity.Name,
                UnitNameSnapshot = "Lon",
                UnitPriceSnapshot = entity.UnitPrice,
                CostPriceSnapshot = entity.CostPrice,
                Quantity = 2,
                LineTotal = entity.UnitPrice * 2
            });
            db.SalesOrders.Add(order);
            await db.SaveChangesAsync();
        }

        var deleteRes = await adminClient.DeleteAsync($"/api/v1/products/{product.Id}");
        deleteRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Excluded from public and admin queries
        (await adminClient.GetAsync($"/api/v1/products/{product.Slug}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await adminClient.GetAsync($"/api/v1/admin/products/{product.Id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Soft-deleted row preserved in DB with IsDeleted = true and SalesOrderItem intact
        using (var db = _factory.CreateDbContext())
        {
            var deleted = await db.Products.IgnoreQueryFilters().SingleAsync(p => p.Id == product.Id);
            deleted.IsDeleted.Should().BeTrue();
            deleted.Status.Should().Be(ProductStatus.Inactive);
            (await db.SalesOrderItems.AnyAsync(i => i.ProductId == product.Id)).Should().BeTrue();
        }
    }
}
