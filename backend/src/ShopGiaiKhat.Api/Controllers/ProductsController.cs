using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.DTOs.Catalog;
using ShopGiaiKhat.Api.Services.Catalog;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1")]
public sealed class ProductsController : ControllerBase
{
    private readonly IProductService _productService;

    public ProductsController(IProductService productService)
    {
        _productService = productService;
    }

    /// <summary>
    /// Public catalog listing (used by Storefront and POS). Never exposes CostPrice.
    /// </summary>
    [HttpGet("products")]
    public async Task<ActionResult<ApiResponse<PagedResult<ProductDto>>>> GetProducts(
        [FromQuery] ProductQueryParams queryParams,
        CancellationToken cancellationToken)
    {
        var result = await _productService.GetPublicProductsAsync(queryParams, cancellationToken);
        return Ok(ApiResponse<PagedResult<ProductDto>>.Ok(result));
    }

    /// <summary>
    /// Public product detail by slug with up to 4 related active products. Never exposes CostPrice.
    /// </summary>
    [HttpGet("products/{slug}")]
    public async Task<ActionResult<ApiResponse<ProductDetailDto>>> GetProductBySlug(
        string slug,
        CancellationToken cancellationToken)
    {
        var result = await _productService.GetPublicProductBySlugAsync(slug, cancellationToken);
        return Ok(ApiResponse<ProductDetailDto>.Ok(result));
    }

    [HttpGet("admin/products")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<PagedResult<ProductAdminDto>>>> GetAdminProducts(
        [FromQuery] ProductQueryParams queryParams,
        CancellationToken cancellationToken)
    {
        var result = await _productService.GetAdminProductsAsync(queryParams, cancellationToken);
        return Ok(ApiResponse<PagedResult<ProductAdminDto>>.Ok(result));
    }

    [HttpGet("admin/products/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<ProductAdminDto>>> GetAdminProductById(
        int id,
        CancellationToken cancellationToken)
    {
        var result = await _productService.GetAdminProductByIdAsync(id, cancellationToken);
        return Ok(ApiResponse<ProductAdminDto>.Ok(result));
    }

    [HttpPost("products")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<ProductAdminDto>>> CreateProduct(
        [FromBody] CreateProductRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _productService.CreateAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<ProductAdminDto>.Ok(created, "Đã tạo sản phẩm."));
    }

    [HttpPut("products/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<ActionResult<ApiResponse<ProductAdminDto>>> UpdateProduct(
        int id,
        [FromBody] UpdateProductRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await _productService.UpdateAsync(id, request, cancellationToken);
        return Ok(ApiResponse<ProductAdminDto>.Ok(updated, "Đã cập nhật sản phẩm."));
    }

    [HttpDelete("products/{id:int}")]
    [Authorize(Roles = "Admin,Warehouse")]
    public async Task<IActionResult> DeleteProduct(int id, CancellationToken cancellationToken)
    {
        await _productService.DeleteAsync(id, cancellationToken);
        return NoContent();
    }

    [HttpPost("products/{id:int}/image")]
    [Authorize(Roles = "Admin,Warehouse")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 6 * 1024 * 1024)]
    public async Task<ActionResult<ApiResponse<ProductImageUploadResponse>>> UploadProductImage(
        int id,
        IFormFile? file,
        CancellationToken cancellationToken)
    {
        var result = await _productService.UploadImageAsync(id, file, cancellationToken);
        return Ok(ApiResponse<ProductImageUploadResponse>.Ok(result, "Đã cập nhật ảnh sản phẩm."));
    }
}
