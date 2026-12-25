using Microsoft.AspNetCore.Http;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.DTOs.Catalog;

namespace ShopGiaiKhat.Api.Services.Catalog;

public interface IProductService
{
    Task<PagedResult<ProductDto>> GetPublicProductsAsync(ProductQueryParams queryParams, CancellationToken cancellationToken = default);
    Task<ProductDetailDto> GetPublicProductBySlugAsync(string slug, CancellationToken cancellationToken = default);
    Task<PagedResult<ProductAdminDto>> GetAdminProductsAsync(ProductQueryParams queryParams, CancellationToken cancellationToken = default);
    Task<ProductAdminDto> GetAdminProductByIdAsync(int id, CancellationToken cancellationToken = default);
    Task<ProductAdminDto> CreateAsync(CreateProductRequest request, CancellationToken cancellationToken = default);
    Task<ProductAdminDto> UpdateAsync(int id, UpdateProductRequest request, CancellationToken cancellationToken = default);
    Task DeleteAsync(int id, CancellationToken cancellationToken = default);
    Task<ProductImageUploadResponse> UploadImageAsync(int id, IFormFile? file, CancellationToken cancellationToken = default);
}
