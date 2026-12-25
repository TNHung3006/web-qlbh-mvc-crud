using System.ComponentModel.DataAnnotations;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.DTOs.Catalog;

// Geography
public sealed class ProvinceDto
{
    public int Id { get; init; }
    public string Code { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
}

public sealed class WardDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public int ProvinceId { get; init; }
}

// Countries
public sealed class CountryDto
{
    public string Code { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
}

// Product Groups
public sealed class ProductGroupDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Slug { get; init; } = string.Empty;
    public int DisplayOrder { get; init; }
}

public sealed class CreateProductGroupRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; init; } = string.Empty;

    [MaxLength(120)]
    public string? Slug { get; init; }

    public int DisplayOrder { get; init; }
}

public sealed class UpdateProductGroupRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; init; } = string.Empty;

    [MaxLength(120)]
    public string? Slug { get; init; }

    public int DisplayOrder { get; init; }
}

// Categories
public sealed class CategoryDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Slug { get; init; } = string.Empty;
    public int ProductGroupId { get; init; }
    public string ProductGroupName { get; init; } = string.Empty;
}

public sealed class CreateCategoryRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; init; } = string.Empty;

    [MaxLength(120)]
    public string? Slug { get; init; }

    [Required]
    public int ProductGroupId { get; init; }
}

public sealed class UpdateCategoryRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; init; } = string.Empty;

    [MaxLength(120)]
    public string? Slug { get; init; }

    [Required]
    public int ProductGroupId { get; init; }
}

// Brands
public sealed class BrandDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string CountryCode { get; init; } = string.Empty;
    public string CountryName { get; init; } = string.Empty;
}

public sealed class CreateBrandRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; init; } = string.Empty;

    [Required]
    [MaxLength(10)]
    public string CountryCode { get; init; } = string.Empty;
}

public sealed class UpdateBrandRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; init; } = string.Empty;

    [Required]
    [MaxLength(10)]
    public string CountryCode { get; init; } = string.Empty;
}

// Units
public sealed class UnitDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
}

public sealed class CreateUnitRequest
{
    [Required]
    [MaxLength(50)]
    public string Name { get; init; } = string.Empty;
}

public sealed class UpdateUnitRequest
{
    [Required]
    [MaxLength(50)]
    public string Name { get; init; } = string.Empty;
}

// Suppliers
public sealed class SupplierDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string Phone { get; init; } = string.Empty;
    public string? Email { get; init; }
    public string? Address { get; init; }
    public int? WardId { get; init; }
    public string? WardName { get; init; }
    public int? ProvinceId { get; init; }
    public string? ProvinceName { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
}

public sealed class CreateSupplierRequest
{
    [Required]
    [MaxLength(150)]
    public string Name { get; init; } = string.Empty;

    [Required]
    [MaxLength(15)]
    public string Phone { get; init; } = string.Empty;

    [MaxLength(150)]
    [EmailAddress]
    public string? Email { get; init; }

    [MaxLength(255)]
    public string? Address { get; init; }

    public int? WardId { get; init; }
}

public sealed class UpdateSupplierRequest
{
    [Required]
    [MaxLength(150)]
    public string Name { get; init; } = string.Empty;

    [Required]
    [MaxLength(15)]
    public string Phone { get; init; } = string.Empty;

    [MaxLength(150)]
    [EmailAddress]
    public string? Email { get; init; }

    [MaxLength(255)]
    public string? Address { get; init; }

    public int? WardId { get; init; }
}

// Products
public sealed class ProductQueryParams
{
    public string? Search { get; init; }
    public int? GroupId { get; init; }
    public int? CategoryId { get; init; }
    public int? BrandId { get; init; }
    public decimal? MinPrice { get; init; }
    public decimal? MaxPrice { get; init; }
    public bool OnSaleOnly { get; init; }
    public bool InStockOnly { get; init; }
    public ProductStatus? Status { get; init; }
    public string? Sort { get; init; } = "newest";
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 12;
}

/// <summary>
/// Public/Cashier product representation. MUST NEVER include CostPrice or LowStockThreshold.
/// </summary>
public class ProductDto
{
    public int Id { get; init; }
    public string Sku { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Slug { get; init; } = string.Empty;
    public string? Description { get; init; }
    public decimal UnitPrice { get; init; }
    public decimal? SalePrice { get; init; }
    public decimal EffectivePrice { get; init; }
    public bool IsOnSale { get; init; }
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
    public int SoldCount { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
}

public sealed class ProductDetailDto : ProductDto
{
    public IReadOnlyList<ProductDto> RelatedProducts { get; init; } = Array.Empty<ProductDto>();
}

/// <summary>
/// Admin/Warehouse product representation including sensitive pricing and threshold metadata.
/// </summary>
public sealed class ProductAdminDto : ProductDto
{
    public decimal CostPrice { get; init; }
    public int LowStockThreshold { get; init; }
}

public sealed class CreateProductRequest
{
    [Required]
    [MaxLength(32)]
    public string Sku { get; init; } = string.Empty;

    [Required]
    [MaxLength(200)]
    public string Name { get; init; } = string.Empty;

    [MaxLength(220)]
    public string? Slug { get; init; }

    [MaxLength(2000)]
    public string? Description { get; init; }

    public decimal UnitPrice { get; init; }
    public decimal? SalePrice { get; init; }
    public decimal CostPrice { get; init; }
    public int StockQuantity { get; init; }
    public int LowStockThreshold { get; init; } = 20;

    [MaxLength(500)]
    public string? ImageUrl { get; init; }

    public ProductStatus Status { get; init; } = ProductStatus.Active;

    [Required]
    public int CategoryId { get; init; }

    [Required]
    public int BrandId { get; init; }

    [Required]
    public int UnitId { get; init; }
}

public sealed class UpdateProductRequest
{
    [Required]
    [MaxLength(32)]
    public string Sku { get; init; } = string.Empty;

    [Required]
    [MaxLength(200)]
    public string Name { get; init; } = string.Empty;

    [MaxLength(220)]
    public string? Slug { get; init; }

    [MaxLength(2000)]
    public string? Description { get; init; }

    public decimal UnitPrice { get; init; }
    public decimal? SalePrice { get; init; }
    public decimal CostPrice { get; init; }
    public int LowStockThreshold { get; init; } = 20;

    [MaxLength(500)]
    public string? ImageUrl { get; init; }

    public ProductStatus Status { get; init; } = ProductStatus.Active;

    [Required]
    public int CategoryId { get; init; }

    [Required]
    public int BrandId { get; init; }

    [Required]
    public int UnitId { get; init; }
}

public sealed class ProductImageUploadResponse
{
    public int Id { get; init; }
    public string ImageUrl { get; init; } = string.Empty;
}
