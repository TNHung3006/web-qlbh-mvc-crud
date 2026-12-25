using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Catalog;
using ShopGiaiKhat.Api.Services.Catalog;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/catalog")]
public sealed class CatalogController : ControllerBase
{
    private readonly AppDbContext _db;

    public CatalogController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet("countries")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<CountryDto>>>> GetCountries(CancellationToken cancellationToken)
    {
        var items = await _db.Countries
            .AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new CountryDto
            {
                Code = c.Code,
                Name = c.Name
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<CountryDto>>.Ok(items));
    }

    // Product Groups
    [HttpGet("groups")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ProductGroupDto>>>> GetGroups(CancellationToken cancellationToken)
    {
        var items = await _db.ProductGroups
            .AsNoTracking()
            .OrderBy(g => g.DisplayOrder)
            .ThenBy(g => g.Name)
            .Select(g => new ProductGroupDto
            {
                Id = g.Id,
                Name = g.Name,
                Slug = g.Slug,
                DisplayOrder = g.DisplayOrder
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<ProductGroupDto>>.Ok(items));
    }

    [HttpPost("groups")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<ProductGroupDto>>> CreateGroup(
        [FromBody] CreateProductGroupRequest request,
        CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Tên nhóm sản phẩm không được để trống.");
        }

        var slug = await GenerateUniqueGroupSlugAsync(
            string.IsNullOrWhiteSpace(request.Slug) ? name : request.Slug,
            excludeId: null,
            cancellationToken);

        var entity = new ProductGroup
        {
            Name = name,
            Slug = slug,
            DisplayOrder = request.DisplayOrder
        };

        _db.ProductGroups.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        var dto = new ProductGroupDto
        {
            Id = entity.Id,
            Name = entity.Name,
            Slug = entity.Slug,
            DisplayOrder = entity.DisplayOrder
        };

        return StatusCode(StatusCodes.Status201Created, ApiResponse<ProductGroupDto>.Ok(dto, "Đã tạo nhóm sản phẩm."));
    }

    [HttpPut("groups/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<ProductGroupDto>>> UpdateGroup(
        int id,
        [FromBody] UpdateProductGroupRequest request,
        CancellationToken cancellationToken)
    {
        var entity = await _db.ProductGroups.FirstOrDefaultAsync(g => g.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy nhóm sản phẩm.");
        }

        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Tên nhóm sản phẩm không được để trống.");
        }

        var slugSource = !string.IsNullOrWhiteSpace(request.Slug)
            ? request.Slug
            : (!string.Equals(entity.Name, name, StringComparison.Ordinal) ? name : entity.Slug);

        entity.Name = name;
        entity.Slug = await GenerateUniqueGroupSlugAsync(slugSource, excludeId: id, cancellationToken);
        entity.DisplayOrder = request.DisplayOrder;

        await _db.SaveChangesAsync(cancellationToken);

        var dto = new ProductGroupDto
        {
            Id = entity.Id,
            Name = entity.Name,
            Slug = entity.Slug,
            DisplayOrder = entity.DisplayOrder
        };

        return Ok(ApiResponse<ProductGroupDto>.Ok(dto, "Đã cập nhật nhóm sản phẩm."));
    }

    [HttpDelete("groups/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<IActionResult> DeleteGroup(int id, CancellationToken cancellationToken)
    {
        var entity = await _db.ProductGroups.FirstOrDefaultAsync(g => g.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy nhóm sản phẩm.");
        }

        var hasCategories = await _db.Categories.AnyAsync(c => c.ProductGroupId == id, cancellationToken);
        if (hasCategories)
        {
            throw new ConflictException("Không thể xóa nhóm sản phẩm đang chứa danh mục con.");
        }

        _db.ProductGroups.Remove(entity);
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    // Categories
    [HttpGet("categories")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<CategoryDto>>>> GetCategories(
        [FromQuery] int? groupId,
        CancellationToken cancellationToken)
    {
        var query = _db.Categories.AsNoTracking();
        if (groupId.HasValue)
        {
            query = query.Where(c => c.ProductGroupId == groupId.Value);
        }

        var items = await query
            .OrderBy(c => c.Name)
            .Select(c => new CategoryDto
            {
                Id = c.Id,
                Name = c.Name,
                Slug = c.Slug,
                ProductGroupId = c.ProductGroupId,
                ProductGroupName = c.ProductGroup.Name
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<CategoryDto>>.Ok(items));
    }

    [HttpPost("categories")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<CategoryDto>>> CreateCategory(
        [FromBody] CreateCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Tên danh mục không được để trống.");
        }

        var group = await _db.ProductGroups.AsNoTracking()
            .FirstOrDefaultAsync(g => g.Id == request.ProductGroupId, cancellationToken);
        if (group is null)
        {
            throw new BusinessRuleException("Nhóm sản phẩm không tồn tại.");
        }

        var slug = await GenerateUniqueCategorySlugAsync(
            string.IsNullOrWhiteSpace(request.Slug) ? name : request.Slug,
            excludeId: null,
            cancellationToken);

        var entity = new Category
        {
            Name = name,
            Slug = slug,
            ProductGroupId = group.Id
        };

        _db.Categories.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        var dto = new CategoryDto
        {
            Id = entity.Id,
            Name = entity.Name,
            Slug = entity.Slug,
            ProductGroupId = entity.ProductGroupId,
            ProductGroupName = group.Name
        };

        return StatusCode(StatusCodes.Status201Created, ApiResponse<CategoryDto>.Ok(dto, "Đã tạo danh mục."));
    }

    [HttpPut("categories/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<CategoryDto>>> UpdateCategory(
        int id,
        [FromBody] UpdateCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var entity = await _db.Categories.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy danh mục.");
        }

        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Tên danh mục không được để trống.");
        }

        var group = await _db.ProductGroups.AsNoTracking()
            .FirstOrDefaultAsync(g => g.Id == request.ProductGroupId, cancellationToken);
        if (group is null)
        {
            throw new BusinessRuleException("Nhóm sản phẩm không tồn tại.");
        }

        var slugSource = !string.IsNullOrWhiteSpace(request.Slug)
            ? request.Slug
            : (!string.Equals(entity.Name, name, StringComparison.Ordinal) ? name : entity.Slug);

        entity.Name = name;
        entity.Slug = await GenerateUniqueCategorySlugAsync(slugSource, excludeId: id, cancellationToken);
        entity.ProductGroupId = group.Id;

        await _db.SaveChangesAsync(cancellationToken);

        var dto = new CategoryDto
        {
            Id = entity.Id,
            Name = entity.Name,
            Slug = entity.Slug,
            ProductGroupId = entity.ProductGroupId,
            ProductGroupName = group.Name
        };

        return Ok(ApiResponse<CategoryDto>.Ok(dto, "Đã cập nhật danh mục."));
    }

    [HttpDelete("categories/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<IActionResult> DeleteCategory(int id, CancellationToken cancellationToken)
    {
        var entity = await _db.Categories.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy danh mục.");
        }

        // Include soft-deleted products because DB FK is Restrict across all rows.
        var hasProducts = await _db.Products
            .IgnoreQueryFilters()
            .AnyAsync(p => p.CategoryId == id, cancellationToken);
        if (hasProducts)
        {
            throw new ConflictException("Không thể xóa danh mục đang được sử dụng bởi sản phẩm.");
        }

        _db.Categories.Remove(entity);
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    // Brands
    [HttpGet("brands")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<BrandDto>>>> GetBrands(CancellationToken cancellationToken)
    {
        var items = await _db.Brands
            .AsNoTracking()
            .OrderBy(b => b.Name)
            .Select(b => new BrandDto
            {
                Id = b.Id,
                Name = b.Name,
                CountryCode = b.CountryCode,
                CountryName = b.Country.Name
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<BrandDto>>.Ok(items));
    }

    [HttpPost("brands")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<BrandDto>>> CreateBrand(
        [FromBody] CreateBrandRequest request,
        CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        var countryCode = request.CountryCode.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Tên thương hiệu không được để trống.");
        }

        var country = await _db.Countries.AsNoTracking()
            .FirstOrDefaultAsync(c => c.Code == countryCode, cancellationToken);
        if (country is null)
        {
            throw new BusinessRuleException("Mã quốc gia không tồn tại.");
        }

        var entity = new Brand
        {
            Name = name,
            CountryCode = country.Code
        };

        _db.Brands.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        var dto = new BrandDto
        {
            Id = entity.Id,
            Name = entity.Name,
            CountryCode = entity.CountryCode,
            CountryName = country.Name
        };

        return StatusCode(StatusCodes.Status201Created, ApiResponse<BrandDto>.Ok(dto, "Đã tạo thương hiệu."));
    }

    [HttpPut("brands/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<BrandDto>>> UpdateBrand(
        int id,
        [FromBody] UpdateBrandRequest request,
        CancellationToken cancellationToken)
    {
        var entity = await _db.Brands.FirstOrDefaultAsync(b => b.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy thương hiệu.");
        }

        var name = request.Name.Trim();
        var countryCode = request.CountryCode.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Tên thương hiệu không được để trống.");
        }

        var country = await _db.Countries.AsNoTracking()
            .FirstOrDefaultAsync(c => c.Code == countryCode, cancellationToken);
        if (country is null)
        {
            throw new BusinessRuleException("Mã quốc gia không tồn tại.");
        }

        entity.Name = name;
        entity.CountryCode = country.Code;
        await _db.SaveChangesAsync(cancellationToken);

        var dto = new BrandDto
        {
            Id = entity.Id,
            Name = entity.Name,
            CountryCode = entity.CountryCode,
            CountryName = country.Name
        };

        return Ok(ApiResponse<BrandDto>.Ok(dto, "Đã cập nhật thương hiệu."));
    }

    [HttpDelete("brands/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<IActionResult> DeleteBrand(int id, CancellationToken cancellationToken)
    {
        var entity = await _db.Brands.FirstOrDefaultAsync(b => b.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy thương hiệu.");
        }

        var hasProducts = await _db.Products
            .IgnoreQueryFilters()
            .AnyAsync(p => p.BrandId == id, cancellationToken);
        if (hasProducts)
        {
            throw new ConflictException("Không thể xóa thương hiệu đang được sử dụng bởi sản phẩm.");
        }

        _db.Brands.Remove(entity);
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    // Units
    [HttpGet("units")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<UnitDto>>>> GetUnits(CancellationToken cancellationToken)
    {
        var items = await _db.Units
            .AsNoTracking()
            .OrderBy(u => u.Name)
            .Select(u => new UnitDto
            {
                Id = u.Id,
                Name = u.Name
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<UnitDto>>.Ok(items));
    }

    [HttpPost("units")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<UnitDto>>> CreateUnit(
        [FromBody] CreateUnitRequest request,
        CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Tên đơn vị tính không được để trống.");
        }

        var entity = new Unit { Name = name };
        _db.Units.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        var dto = new UnitDto
        {
            Id = entity.Id,
            Name = entity.Name
        };

        return StatusCode(StatusCodes.Status201Created, ApiResponse<UnitDto>.Ok(dto, "Đã tạo đơn vị tính."));
    }

    [HttpPut("units/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<UnitDto>>> UpdateUnit(
        int id,
        [FromBody] UpdateUnitRequest request,
        CancellationToken cancellationToken)
    {
        var entity = await _db.Units.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy đơn vị tính.");
        }

        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleException("Tên đơn vị tính không được để trống.");
        }

        entity.Name = name;
        await _db.SaveChangesAsync(cancellationToken);

        var dto = new UnitDto
        {
            Id = entity.Id,
            Name = entity.Name
        };

        return Ok(ApiResponse<UnitDto>.Ok(dto, "Đã cập nhật đơn vị tính."));
    }

    [HttpDelete("units/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<IActionResult> DeleteUnit(int id, CancellationToken cancellationToken)
    {
        var entity = await _db.Units.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy đơn vị tính.");
        }

        var hasProducts = await _db.Products
            .IgnoreQueryFilters()
            .AnyAsync(p => p.UnitId == id, cancellationToken);
        if (hasProducts)
        {
            throw new ConflictException("Không thể xóa đơn vị tính đang được sử dụng bởi sản phẩm.");
        }

        _db.Units.Remove(entity);
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    // Suppliers (Admin & Warehouse only)
    [HttpGet("suppliers")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SupplierDto>>>> GetSuppliers(
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var query = _db.Suppliers.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(s =>
                s.Name.ToLower().Contains(term) ||
                s.Phone.ToLower().Contains(term) ||
                (s.Email != null && s.Email.ToLower().Contains(term)));
        }

        var items = await query
            .OrderBy(s => s.Name)
            .Select(s => new SupplierDto
            {
                Id = s.Id,
                Name = s.Name,
                Phone = s.Phone,
                Email = s.Email,
                Address = s.Address,
                WardId = s.WardId,
                WardName = s.Ward != null ? s.Ward.Name : null,
                ProvinceId = s.Ward != null ? s.Ward.ProvinceId : null,
                ProvinceName = s.Ward != null ? s.Ward.Province.Name : null,
                CreatedAt = s.CreatedAt,
                UpdatedAt = s.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<SupplierDto>>.Ok(items));
    }

    [HttpGet("suppliers/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<SupplierDto>>> GetSupplierById(
        int id,
        CancellationToken cancellationToken)
    {
        var item = await _db.Suppliers
            .AsNoTracking()
            .Where(s => s.Id == id)
            .Select(s => new SupplierDto
            {
                Id = s.Id,
                Name = s.Name,
                Phone = s.Phone,
                Email = s.Email,
                Address = s.Address,
                WardId = s.WardId,
                WardName = s.Ward != null ? s.Ward.Name : null,
                ProvinceId = s.Ward != null ? s.Ward.ProvinceId : null,
                ProvinceName = s.Ward != null ? s.Ward.Province.Name : null,
                CreatedAt = s.CreatedAt,
                UpdatedAt = s.UpdatedAt
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (item is null)
        {
            throw new NotFoundException("Không tìm thấy nhà cung cấp.");
        }

        return Ok(ApiResponse<SupplierDto>.Ok(item));
    }

    [HttpPost("suppliers")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<SupplierDto>>> CreateSupplier(
        [FromBody] CreateSupplierRequest request,
        CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        var phone = request.Phone.Trim();
        if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(phone))
        {
            throw new BusinessRuleException("Tên nhà cung cấp và số điện thoại không được để trống.");
        }

        if (request.WardId.HasValue && !await _db.Wards.AnyAsync(w => w.Id == request.WardId.Value, cancellationToken))
        {
            throw new BusinessRuleException("Phường/xã không tồn tại.");
        }

        var now = DateTime.UtcNow;
        var entity = new Supplier
        {
            Name = name,
            Phone = phone,
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
            Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim(),
            WardId = request.WardId,
            IsDeleted = false,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Suppliers.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        var created = await GetSupplierDtoAsync(entity.Id, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<SupplierDto>.Ok(created, "Đã tạo nhà cung cấp."));
    }

    [HttpPut("suppliers/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<SupplierDto>>> UpdateSupplier(
        int id,
        [FromBody] UpdateSupplierRequest request,
        CancellationToken cancellationToken)
    {
        var entity = await _db.Suppliers.FirstOrDefaultAsync(s => s.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy nhà cung cấp.");
        }

        var name = request.Name.Trim();
        var phone = request.Phone.Trim();
        if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(phone))
        {
            throw new BusinessRuleException("Tên nhà cung cấp và số điện thoại không được để trống.");
        }

        if (request.WardId.HasValue && !await _db.Wards.AnyAsync(w => w.Id == request.WardId.Value, cancellationToken))
        {
            throw new BusinessRuleException("Phường/xã không tồn tại.");
        }

        entity.Name = name;
        entity.Phone = phone;
        entity.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        entity.Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();
        entity.WardId = request.WardId;
        entity.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);

        var updated = await GetSupplierDtoAsync(entity.Id, cancellationToken);
        return Ok(ApiResponse<SupplierDto>.Ok(updated, "Đã cập nhật nhà cung cấp."));
    }

    [HttpDelete("suppliers/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<IActionResult> DeleteSupplier(int id, CancellationToken cancellationToken)
    {
        var entity = await _db.Suppliers.FirstOrDefaultAsync(s => s.Id == id, cancellationToken);
        if (entity is null)
        {
            throw new NotFoundException("Không tìm thấy nhà cung cấp.");
        }

        entity.IsDeleted = true;
        entity.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    private async Task<SupplierDto> GetSupplierDtoAsync(int id, CancellationToken cancellationToken)
    {
        return await _db.Suppliers
            .AsNoTracking()
            .Where(s => s.Id == id)
            .Select(s => new SupplierDto
            {
                Id = s.Id,
                Name = s.Name,
                Phone = s.Phone,
                Email = s.Email,
                Address = s.Address,
                WardId = s.WardId,
                WardName = s.Ward != null ? s.Ward.Name : null,
                ProvinceId = s.Ward != null ? s.Ward.ProvinceId : null,
                ProvinceName = s.Ward != null ? s.Ward.Province.Name : null,
                CreatedAt = s.CreatedAt,
                UpdatedAt = s.UpdatedAt
            })
            .SingleAsync(cancellationToken);
    }

    private async Task<string> GenerateUniqueGroupSlugAsync(string source, int? excludeId, CancellationToken cancellationToken)
    {
        const int maxLen = 120;
        var baseSlug = ProductService.ToSlug(source, maxLen);
        var candidate = baseSlug;
        var suffix = 2;

        while (await _db.ProductGroups.AnyAsync(g => g.Slug == candidate && (!excludeId.HasValue || g.Id != excludeId.Value), cancellationToken))
        {
            var tail = $"-{suffix}";
            var prefixMax = maxLen - tail.Length;
            var prefix = baseSlug.Length > prefixMax ? baseSlug[..prefixMax].TrimEnd('-') : baseSlug;
            candidate = $"{prefix}{tail}";
            suffix++;
        }

        return candidate;
    }

    private async Task<string> GenerateUniqueCategorySlugAsync(string source, int? excludeId, CancellationToken cancellationToken)
    {
        const int maxLen = 120;
        var baseSlug = ProductService.ToSlug(source, maxLen);
        var candidate = baseSlug;
        var suffix = 2;

        while (await _db.Categories.AnyAsync(c => c.Slug == candidate && (!excludeId.HasValue || c.Id != excludeId.Value), cancellationToken))
        {
            var tail = $"-{suffix}";
            var prefixMax = maxLen - tail.Length;
            var prefix = baseSlug.Length > prefixMax ? baseSlug[..prefixMax].TrimEnd('-') : baseSlug;
            candidate = $"{prefix}{tail}";
            suffix++;
        }

        return candidate;
    }
}
