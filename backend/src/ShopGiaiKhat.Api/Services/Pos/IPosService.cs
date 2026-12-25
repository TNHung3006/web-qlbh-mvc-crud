using ShopGiaiKhat.Api.DTOs.Orders;
using ShopGiaiKhat.Api.DTOs.Pos;

namespace ShopGiaiKhat.Api.Services.Pos;

public interface IPosService
{
    Task<SalesOrderDto> CheckoutAsync(
        int staffId,
        PosCheckoutRequest request,
        CancellationToken ct = default);
}
