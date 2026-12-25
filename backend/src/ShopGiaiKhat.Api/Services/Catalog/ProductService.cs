using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Catalog;
using ShopGiaiKhat.Api.Helpers;

namespace ShopGiaiKhat.Api.Services.Catalog;

public sealed class ProductService : IProductService
{
    private static readonly Regex NonAlphanumericRegex = new("[^a-z0-9]+", RegexOptions.Compiled);

    private readonly AppDbContext _db;
    private readonly SafeFileStorage _fileStorage;

    public ProductService(AppDbContext db, SafeFileStorage fileStorage)
    {
        _db = db;
        _fileStorage = fileStorage;
    }

    public async Task<PagedResult<ProductDto>> GetPublicProductsAsync(
        ProductQueryParams queryParams,
        CancellationToken cancellationToken = default)
    {
        var page = Math.Max(1, queryParams.Page);
        var pageSize = Math.Clamp(queryParams.PageSize, 1, 100);

        var query = BuildFilteredQuery(queryParams, includeInactive: false);

        var totalCount = await query.CountAsync(cancellationToken);
        var orderedQuery = ApplySorting(query, queryParams.Sort);

        var rows = await orderedQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new ProductRow
            {
                Id = p.Id,
                Sku = p.Sku,
                Name = p.Name,
                Slug = p.Slug,
                Description = p.Description,
                UnitPrice = p.UnitPrice,
                SalePrice = p.SalePrice,
                StockQuantity = p.StockQuantity,
                ImageUrl = p.ImageUrl,
                Status = p.Status,
                CategoryId = p.CategoryId,
                CategoryName = p.Category.Name,
                CategorySlug = p.Category.Slug,
                GroupId = p.Category.ProductGroupId,
                GroupName = p.Category.ProductGroup.Name,
                BrandId = p.BrandId,
                BrandName = p.Brand.Name,
                UnitId = p.UnitId,
                UnitName = p.Unit.Name,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        var soldCounts = await GetSoldCountsAsync(rows.Select(r => r.Id).ToList(), cancellationToken);
        var items = rows
            .Select(r => MapToPublicDto(r, soldCounts.GetValueOrDefault(r.Id)))
            .ToList();

        return new PagedResult<ProductDto>(items, totalCount, page, pageSize);
    }

    public async Task<ProductDetailDto> GetPublicProductBySlugAsync(
        string slug,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(slug))
        {
            throw new NotFoundException("Không tìm thấy sản phẩm.");
        }

        var normalizedSlug = slug.Trim().ToLowerInvariant();
        var row = await _db.Products
            .AsNoTracking()
            .Where(p => p.Slug.ToLower() == normalizedSlug && p.Status != ProductStatus.Inactive)
            .Select(p => new ProductRow
            {
                Id = p.Id,
                Sku = p.Sku,
                Name = p.Name,
                Slug = p.Slug,
                Description = p.Description,
                UnitPrice = p.UnitPrice,
                SalePrice = p.SalePrice,
                StockQuantity = p.StockQuantity,
                ImageUrl = p.ImageUrl,
                Status = p.Status,
                CategoryId = p.CategoryId,
                CategoryName = p.Category.Name,
                CategorySlug = p.Category.Slug,
                GroupId = p.Category.ProductGroupId,
                GroupName = p.Category.ProductGroup.Name,
                BrandId = p.BrandId,
                BrandName = p.Brand.Name,
                UnitId = p.UnitId,
                UnitName = p.Unit.Name,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (row is null)
        {
            throw new NotFoundException("Không tìm thấy sản phẩm.");
        }

        var relatedRows = await _db.Products
            .AsNoTracking()
            .Where(p => p.CategoryId == row.CategoryId &&
                        p.Id != row.Id &&
                        p.Status == ProductStatus.Active)
            .OrderByDescending(p => p.StockQuantity > 0)
            .ThenByDescending(p => p.CreatedAt)
            .ThenByDescending(p => p.Id)
            .Take(4)
            .Select(p => new ProductRow
            {
                Id = p.Id,
                Sku = p.Sku,
                Name = p.Name,
                Slug = p.Slug,
                Description = p.Description,
                UnitPrice = p.UnitPrice,
                SalePrice = p.SalePrice,
                StockQuantity = p.StockQuantity,
                ImageUrl = p.ImageUrl,
                Status = p.Status,
                CategoryId = p.CategoryId,
                CategoryName = p.Category.Name,
                CategorySlug = p.Category.Slug,
                GroupId = p.Category.ProductGroupId,
                GroupName = p.Category.ProductGroup.Name,
                BrandId = p.BrandId,
                BrandName = p.Brand.Name,
                UnitId = p.UnitId,
                UnitName = p.Unit.Name,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        var allIds = relatedRows.Select(r => r.Id).Append(row.Id).ToList();
        var soldCounts = await GetSoldCountsAsync(allIds, cancellationToken);

        return new ProductDetailDto
        {
            Id = row.Id,
            Sku = row.Sku,
            Name = row.Name,
            Slug = row.Slug,
            Description = row.Description,
            UnitPrice = row.UnitPrice,
            SalePrice = row.SalePrice,
            EffectivePrice = row.SalePrice ?? row.UnitPrice,
            IsOnSale = row.SalePrice.HasValue && row.SalePrice.Value < row.UnitPrice,
            StockQuantity = row.StockQuantity,
            ImageUrl = row.ImageUrl,
            Status = row.Status,
            CategoryId = row.CategoryId,
            CategoryName = row.CategoryName,
            CategorySlug = row.CategorySlug,
            GroupId = row.GroupId,
            GroupName = row.GroupName,
            BrandId = row.BrandId,
            BrandName = row.BrandName,
            UnitId = row.UnitId,
            UnitName = row.UnitName,
            SoldCount = soldCounts.GetValueOrDefault(row.Id),
            CreatedAt = row.CreatedAt,
            UpdatedAt = row.UpdatedAt,
            RelatedProducts = relatedRows
                .Select(r => MapToPublicDto(r, soldCounts.GetValueOrDefault(r.Id)))
                .ToList()
        };
    }

    public async Task<PagedResult<ProductAdminDto>> GetAdminProductsAsync(
        ProductQueryParams queryParams,
        CancellationToken cancellationToken = default)
    {
        var page = Math.Max(1, queryParams.Page);
        var pageSize = Math.Clamp(queryParams.PageSize, 1, 100);

        var query = BuildFilteredQuery(queryParams, includeInactive: true);

        var totalCount = await query.CountAsync(cancellationToken);
        var orderedQuery = ApplySorting(query, queryParams.Sort);

        var rows = await orderedQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new ProductAdminRow
            {
                Id = p.Id,
                Sku = p.Sku,
                Name = p.Name,
                Slug = p.Slug,
                Description = p.Description,
                UnitPrice = p.UnitPrice,
                SalePrice = p.SalePrice,
                CostPrice = p.CostPrice,
                StockQuantity = p.StockQuantity,
                LowStockThreshold = p.LowStockThreshold,
                ImageUrl = p.ImageUrl,
                Status = p.Status,
                CategoryId = p.CategoryId,
                CategoryName = p.Category.Name,
                CategorySlug = p.Category.Slug,
                GroupId = p.Category.ProductGroupId,
                GroupName = p.Category.ProductGroup.Name,
                BrandId = p.BrandId,
                BrandName = p.Brand.Name,
                UnitId = p.UnitId,
                UnitName = p.Unit.Name,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        var soldCounts = await GetSoldCountsAsync(rows.Select(r => r.Id).ToList(), cancellationToken);
        var items = rows
            .Select(r => MapToAdminDto(r, soldCounts.GetValueOrDefault(r.Id)))
            .ToList();

        return new PagedResult<ProductAdminDto>(items, totalCount, page, pageSize);
    }

    public async Task<ProductAdminDto> GetAdminProductByIdAsync(int id, CancellationToken cancellationToken = default)
    {
        var row = await _db.Products
            .AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => new ProductAdminRow
            {
                Id = p.Id,
                Sku = p.Sku,
                Name = p.Name,
                Slug = p.Slug,
                Description = p.Description,
                UnitPrice = p.UnitPrice,
                SalePrice = p.SalePrice,
                CostPrice = p.CostPrice,
                StockQuantity = p.StockQuantity,
                LowStockThreshold = p.LowStockThreshold,
                ImageUrl = p.ImageUrl,
                Status = p.Status,
                CategoryId = p.CategoryId,
                CategoryName = p.Category.Name,
                CategorySlug = p.Category.Slug,
                GroupId = p.Category.ProductGroupId,
                GroupName = p.Category.ProductGroup.Name,
                BrandId = p.BrandId,
                BrandName = p.Brand.Name,
                UnitId = p.UnitId,
                UnitName = p.Unit.Name,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (row is null)
        {
            throw new NotFoundException("Không tìm thấy sản phẩm.");
        }

        var soldCounts = await GetSoldCountsAsync(new[] { row.Id }, cancellationToken);
        return MapToAdminDto(row, soldCounts.GetValueOrDefault(row.Id));
    }

    public async Task<ProductAdminDto> CreateAsync(CreateProductRequest request, CancellationToken cancellationToken = default)
    {
        var sku = request.Sku?.Trim() ?? string.Empty;
        var name = request.Name?.Trim() ?? string.Empty;

        ValidateProductFields(sku, name, request.Description, request.UnitPrice, request.SalePrice, request.CostPrice, request.LowStockThreshold, request.Status);
        if (request.StockQuantity < 0)
        {
            throw new BusinessRuleException("Số lượng tồn kho không được âm.");
        }

        await ValidateProductReferencesAsync(request.CategoryId, request.BrandId, request.UnitId, cancellationToken);
        await EnsureUniqueSkuAsync(sku, excludeId: null, cancellationToken);

        var slug = await GenerateUniqueProductSlugAsync(
            string.IsNullOrWhiteSpace(request.Slug) ? name : request.Slug,
            excludeId: null,
            cancellationToken);

        var now = DateTime.UtcNow;
        var entity = new Product
        {
            Sku = sku,
            Name = name,
            Slug = slug,
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            UnitPrice = request.UnitPrice,
            SalePrice = request.SalePrice,
            CostPrice = request.CostPrice,
            StockQuantity = request.StockQuantity,
            LowStockThreshold = request.LowStockThreshold,
            ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? null : request.ImageUrl.Trim(),
            Status = request.Status,
            CategoryId = request.CategoryId,
            BrandId = request.BrandId,
            UnitId = request.UnitId,
            RowVersion = _db.Database.IsSqlite() ? RandomNumberGenerator.GetBytes(8) : new byte[8],
            IsDeleted = false,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Products.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetAdminProductByIdAsync(entity.Id, cancellationToken);
    }

    public async Task<ProductAdminDto> UpdateAsync(int id, UpdateProductRequest request, CancellationToken cancellationToken = default)
    {
        var entity = await _db.Products.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy sản phẩm.");
        }

        var sku = request.Sku?.Trim() ?? string.Empty;
        var name = request.Name?.Trim() ?? string.Empty;

        ValidateProductFields(sku, name, request.Description, request.UnitPrice, request.SalePrice, request.CostPrice, request.LowStockThreshold, request.Status);
        await ValidateProductReferencesAsync(request.CategoryId, request.BrandId, request.UnitId, cancellationToken);
        await EnsureUniqueSkuAsync(sku, excludeId: id, cancellationToken);

        var slugSource = !string.IsNullOrWhiteSpace(request.Slug)
            ? request.Slug
            : (!string.Equals(entity.Name, name, StringComparison.Ordinal) ? name : entity.Slug);

        var slug = await GenerateUniqueProductSlugAsync(slugSource, excludeId: id, cancellationToken);

        entity.Sku = sku;
        entity.Name = name;
        entity.Slug = slug;
        entity.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        entity.UnitPrice = request.UnitPrice;
        entity.SalePrice = request.SalePrice;
        entity.CostPrice = request.CostPrice;
        entity.LowStockThreshold = request.LowStockThreshold;
        if (request.ImageUrl is not null)
        {
            entity.ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? null : request.ImageUrl.Trim();
        }
        entity.Status = request.Status;
        entity.CategoryId = request.CategoryId;
        entity.BrandId = request.BrandId;
        entity.UnitId = request.UnitId;
        entity.UpdatedAt = DateTime.UtcNow;

        if (_db.Database.IsSqlite())
        {
            entity.RowVersion = RandomNumberGenerator.GetBytes(8);
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await GetAdminProductByIdAsync(entity.Id, cancellationToken);
    }

    public async Task DeleteAsync(int id, CancellationToken cancellationToken = default)
    {
        var entity = await _db.Products.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy sản phẩm.");
        }

        entity.IsDeleted = true;
        entity.Status = ProductStatus.Inactive;
        entity.UpdatedAt = DateTime.UtcNow;

        if (_db.Database.IsSqlite())
        {
            entity.RowVersion = RandomNumberGenerator.GetBytes(8);
        }

        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<ProductImageUploadResponse> UploadImageAsync(
        int id,
        IFormFile? file,
        CancellationToken cancellationToken = default)
    {
        var entity = await _db.Products.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy sản phẩm.");
        }

        var oldImageUrl = entity.ImageUrl;
        var newImageUrl = await _fileStorage.SaveProductImageAsync(file, cancellationToken);

        entity.ImageUrl = newImageUrl;
        entity.UpdatedAt = DateTime.UtcNow;
        if (_db.Database.IsSqlite())
        {
            entity.RowVersion = RandomNumberGenerator.GetBytes(8);
        }

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            _fileStorage.DeleteProductImage(newImageUrl);
            throw;
        }

        if (!string.IsNullOrWhiteSpace(oldImageUrl) &&
            !string.Equals(oldImageUrl, newImageUrl, StringComparison.OrdinalIgnoreCase))
        {
            _fileStorage.DeleteProductImage(oldImageUrl);
        }

        return new ProductImageUploadResponse
        {
            Id = entity.Id,
            ImageUrl = newImageUrl
        };
    }

    public static string ToSlug(string input, int maxLength = 200)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return "item";
        }

        var replaced = input
            .Trim()
            .Replace('đ', 'd')
            .Replace('Đ', 'D');

        var decomposed = replaced.Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            var category = CharUnicodeInfo.GetUnicodeCategory(ch);
            if (category != UnicodeCategory.NonSpacingMark)
            {
                builder.Append(ch);
            }
        }

        var cleaned = builder.ToString().Normalize(NormalizationForm.FormC).ToLowerInvariant();
        var slug = NonAlphanumericRegex.Replace(cleaned, "-").Trim('-');
        if (string.IsNullOrWhiteSpace(slug))
        {
            slug = "item";
        }

        return slug.Length > maxLength ? slug[..maxLength].TrimEnd('-') : slug;
    }

    private IQueryable<Product> BuildFilteredQuery(ProductQueryParams queryParams, bool includeInactive)
    {
        var isSqlite = _db.Database.IsSqlite();
        var query = _db.Products.AsNoTracking();

        if (!includeInactive)
        {
            query = query.Where(p => p.Status != ProductStatus.Inactive);
        }
        else if (queryParams.Status.HasValue)
        {
            if (!Enum.IsDefined(queryParams.Status.Value))
            {
                throw new BusinessRuleException("Trạng thái sản phẩm không hợp lệ.");
            }
            query = query.Where(p => p.Status == queryParams.Status.Value);
        }

        if (!string.IsNullOrWhiteSpace(queryParams.Search))
        {
            var term = queryParams.Search.Trim().ToLowerInvariant();
            query = query.Where(p =>
                p.Name.ToLower().Contains(term) ||
                p.Sku.ToLower().Contains(term) ||
                p.Slug.ToLower().Contains(term));
        }

        if (queryParams.GroupId.HasValue)
        {
            var groupId = queryParams.GroupId.Value;
            query = query.Where(p => p.Category.ProductGroupId == groupId);
        }

        if (queryParams.CategoryId.HasValue)
        {
            var categoryId = queryParams.CategoryId.Value;
            query = query.Where(p => p.CategoryId == categoryId);
        }

        if (queryParams.BrandId.HasValue)
        {
            var brandId = queryParams.BrandId.Value;
            query = query.Where(p => p.BrandId == brandId);
        }

        if (queryParams.OnSaleOnly)
        {
            query = isSqlite
                ? query.Where(p => p.SalePrice != null && (double)p.SalePrice.Value < (double)p.UnitPrice)
                : query.Where(p => p.SalePrice != null && p.SalePrice.Value < p.UnitPrice);
        }

        if (queryParams.InStockOnly)
        {
            query = query.Where(p => p.StockQuantity > 0 && p.Status == ProductStatus.Active);
        }

        if (queryParams.MinPrice.HasValue)
        {
            var min = queryParams.MinPrice.Value;
            var minDouble = (double)min;
            query = isSqlite
                ? query.Where(p => (double)(p.SalePrice ?? p.UnitPrice) >= minDouble)
                : query.Where(p => (p.SalePrice ?? p.UnitPrice) >= min);
        }

        if (queryParams.MaxPrice.HasValue)
        {
            var max = queryParams.MaxPrice.Value;
            var maxDouble = (double)max;
            query = isSqlite
                ? query.Where(p => (double)(p.SalePrice ?? p.UnitPrice) <= maxDouble)
                : query.Where(p => (p.SalePrice ?? p.UnitPrice) <= max);
        }

        return query;
    }

    private IOrderedQueryable<Product> ApplySorting(IQueryable<Product> query, string? sort)
    {
        var isSqlite = _db.Database.IsSqlite();
        var sortKey = sort?.Trim().ToLowerInvariant() ?? "newest";

        return sortKey switch
        {
            "price_asc" => isSqlite
                ? query.OrderBy(p => (double)(p.SalePrice ?? p.UnitPrice)).ThenBy(p => p.Id)
                : query.OrderBy(p => p.SalePrice ?? p.UnitPrice).ThenBy(p => p.Id),
            "price_desc" => isSqlite
                ? query.OrderByDescending(p => (double)(p.SalePrice ?? p.UnitPrice)).ThenBy(p => p.Id)
                : query.OrderByDescending(p => p.SalePrice ?? p.UnitPrice).ThenBy(p => p.Id),
            "best_selling" => query
                .OrderByDescending(p => _db.SalesOrderItems
                    .Where(i => i.ProductId == p.Id && i.SalesOrder.OrderStatus == OrderStatus.Completed)
                    .Sum(i => (int?)i.Quantity) ?? 0)
                .ThenByDescending(p => p.CreatedAt)
                .ThenByDescending(p => p.Id),
            _ => query.OrderByDescending(p => p.CreatedAt).ThenByDescending(p => p.Id)
        };
    }

    private async Task<Dictionary<int, int>> GetSoldCountsAsync(
        IReadOnlyCollection<int> productIds,
        CancellationToken cancellationToken)
    {
        if (productIds.Count == 0)
        {
            return new Dictionary<int, int>();
        }

        return await _db.SalesOrderItems
            .AsNoTracking()
            .Where(i => productIds.Contains(i.ProductId) && i.SalesOrder.OrderStatus == OrderStatus.Completed)
            .GroupBy(i => i.ProductId)
            .Select(g => new { ProductId = g.Key, Total = g.Sum(i => i.Quantity) })
            .ToDictionaryAsync(x => x.ProductId, x => x.Total, cancellationToken);
    }

    private static void ValidateProductFields(
        string sku,
        string name,
        string? description,
        decimal unitPrice,
        decimal? salePrice,
        decimal costPrice,
        int lowStockThreshold,
        ProductStatus status)
    {
        if (string.IsNullOrWhiteSpace(sku) || sku.Length > 32)
        {
            throw new BusinessRuleException("SKU không được để trống và tối đa 32 ký tự.");
        }

        if (string.IsNullOrWhiteSpace(name) || name.Length > 200)
        {
            throw new BusinessRuleException("Tên sản phẩm không được để trống và tối đa 200 ký tự.");
        }

        if (!string.IsNullOrEmpty(description) && description.Length > 2000)
        {
            throw new BusinessRuleException("Mô tả sản phẩm tối đa 2000 ký tự.");
        }

        if (unitPrice <= 0)
        {
            throw new BusinessRuleException("Giá bán niêm yết phải lớn hơn 0.");
        }

        if (costPrice < 0)
        {
            throw new BusinessRuleException("Giá vốn không được âm.");
        }

        if (salePrice.HasValue && (salePrice.Value <= 0 || salePrice.Value >= unitPrice))
        {
            throw new BusinessRuleException("Giá khuyến mãi phải lớn hơn 0 và nhỏ hơn giá bán niêm yết.");
        }

        if (lowStockThreshold < 0)
        {
            throw new BusinessRuleException("Ngưỡng cảnh báo tồn kho không được âm.");
        }

        if (!Enum.IsDefined(status))
        {
            throw new BusinessRuleException("Trạng thái sản phẩm không hợp lệ.");
        }
    }

    private async Task ValidateProductReferencesAsync(
        int categoryId,
        int brandId,
        int unitId,
        CancellationToken cancellationToken)
    {
        if (!await _db.Categories.AnyAsync(c => c.Id == categoryId, cancellationToken))
        {
            throw new BusinessRuleException("Danh mục sản phẩm không tồn tại.");
        }

        if (!await _db.Brands.AnyAsync(b => b.Id == brandId, cancellationToken))
        {
            throw new BusinessRuleException("Thương hiệu không tồn tại.");
        }

        if (!await _db.Units.AnyAsync(u => u.Id == unitId, cancellationToken))
        {
            throw new BusinessRuleException("Đơn vị tính không tồn tại.");
        }
    }

    private async Task EnsureUniqueSkuAsync(string sku, int? excludeId, CancellationToken cancellationToken)
    {
        var skuLower = sku.ToLowerInvariant();
        var exists = await _db.Products
            .IgnoreQueryFilters()
            .AnyAsync(p => p.Sku.ToLower() == skuLower && (!excludeId.HasValue || p.Id != excludeId.Value), cancellationToken);

        if (exists)
        {
            throw new ConflictException($"Mã SKU '{sku}' đã tồn tại.");
        }
    }

    private async Task<string> GenerateUniqueProductSlugAsync(
        string source,
        int? excludeId,
        CancellationToken cancellationToken)
    {
        const int maxLen = 220;
        var baseSlug = ToSlug(source, maxLen);
        var candidate = baseSlug;
        var suffix = 2;

        while (await _db.Products
                   .IgnoreQueryFilters()
                   .AnyAsync(p => p.Slug == candidate && (!excludeId.HasValue || p.Id != excludeId.Value), cancellationToken))
        {
            var tail = $"-{suffix}";
            var prefixMax = maxLen - tail.Length;
            var prefix = baseSlug.Length > prefixMax ? baseSlug[..prefixMax].TrimEnd('-') : baseSlug;
            candidate = $"{prefix}{tail}";
            suffix++;
        }

        return candidate;
    }

    private static ProductDto MapToPublicDto(ProductRow row, int soldCount) =>
        new()
        {
            Id = row.Id,
            Sku = row.Sku,
            Name = row.Name,
            Slug = row.Slug,
            Description = row.Description,
            UnitPrice = row.UnitPrice,
            SalePrice = row.SalePrice,
            EffectivePrice = row.SalePrice ?? row.UnitPrice,
            IsOnSale = row.SalePrice.HasValue && row.SalePrice.Value < row.UnitPrice,
            StockQuantity = row.StockQuantity,
            ImageUrl = row.ImageUrl,
            Status = row.Status,
            CategoryId = row.CategoryId,
            CategoryName = row.CategoryName,
            CategorySlug = row.CategorySlug,
            GroupId = row.GroupId,
            GroupName = row.GroupName,
            BrandId = row.BrandId,
            BrandName = row.BrandName,
            UnitId = row.UnitId,
            UnitName = row.UnitName,
            SoldCount = soldCount,
            CreatedAt = row.CreatedAt,
            UpdatedAt = row.UpdatedAt
        };

    private static ProductAdminDto MapToAdminDto(ProductAdminRow row, int soldCount) =>
        new()
        {
            Id = row.Id,
            Sku = row.Sku,
            Name = row.Name,
            Slug = row.Slug,
            Description = row.Description,
            UnitPrice = row.UnitPrice,
            SalePrice = row.SalePrice,
            EffectivePrice = row.SalePrice ?? row.UnitPrice,
            IsOnSale = row.SalePrice.HasValue && row.SalePrice.Value < row.UnitPrice,
            CostPrice = row.CostPrice,
            StockQuantity = row.StockQuantity,
            LowStockThreshold = row.LowStockThreshold,
            ImageUrl = row.ImageUrl,
            Status = row.Status,
            CategoryId = row.CategoryId,
            CategoryName = row.CategoryName,
            CategorySlug = row.CategorySlug,
            GroupId = row.GroupId,
            GroupName = row.GroupName,
            BrandId = row.BrandId,
            BrandName = row.BrandName,
            UnitId = row.UnitId,
            UnitName = row.UnitName,
            SoldCount = soldCount,
            CreatedAt = row.CreatedAt,
            UpdatedAt = row.UpdatedAt
        };

    private class ProductRow
    {
        public int Id { get; init; }
        public string Sku { get; init; } = string.Empty;
        public string Name { get; init; } = string.Empty;
        public string Slug { get; init; } = string.Empty;
        public string? Description { get; init; }
        public decimal UnitPrice { get; init; }
        public decimal? SalePrice { get; init; }
        public int StockQuantity { get; init; }
        public string? ImageUrl { get; init; }
        public ProductStatus Status { get; init; }
        public int CategoryId { get; init; }
        public string CategoryName { get; init; } = string.Empty;
        public string CategorySlug { get; init; } = string.Empty;
        public int GroupId { get; init; }
        public string GroupName { get; init; } = string.Empty;
        public int BrandId { get; init; }
        public string BrandName { get; init; } = string.Empty;
        public int UnitId { get; init; }
        public string UnitName { get; init; } = string.Empty;
        public DateTime CreatedAt { get; init; }
        public DateTime UpdatedAt { get; init; }
    }

    private sealed class ProductAdminRow : ProductRow
    {
        public decimal CostPrice { get; init; }
        public int LowStockThreshold { get; init; }
    }
}
