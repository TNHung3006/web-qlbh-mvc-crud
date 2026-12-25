using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.DTOs.Catalog;

namespace ShopGiaiKhat.Api.Controllers;

[ApiController]
[Route("api/v1/geography")]
public sealed class GeographyController : ControllerBase
{
    private readonly AppDbContext _db;

    public GeographyController(AppDbContext db)
    {
        _db = db;
    }

    [HttpGet("provinces")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ProvinceDto>>>> GetProvinces(CancellationToken cancellationToken)
    {
        var provinces = await _db.Provinces
            .AsNoTracking()
            .OrderBy(p => p.Name)
            .Select(p => new ProvinceDto
            {
                Id = p.Id,
                Code = p.Code,
                Name = p.Name
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<ProvinceDto>>.Ok(provinces));
    }

    [HttpGet("provinces/{id:int}/wards")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<WardDto>>>> GetWardsByProvince(
        int id,
        CancellationToken cancellationToken)
    {
        var exists = await _db.Provinces.AnyAsync(p => p.Id == id, cancellationToken);
        if (!exists)
        {
            throw new NotFoundException("Không tìm thấy tỉnh/thành phố.");
        }

        var wards = await _db.Wards
            .AsNoTracking()
            .Where(w => w.ProvinceId == id)
            .OrderBy(w => w.Name)
            .Select(w => new WardDto
            {
                Id = w.Id,
                Name = w.Name,
                ProvinceId = w.ProvinceId
            })
            .ToListAsync(cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<WardDto>>.Ok(wards));
    }
}
