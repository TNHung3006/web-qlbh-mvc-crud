using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Orders;

namespace ShopGiaiKhat.Api.DTOs.Pos;

public sealed class PosCheckoutRequest
{
    public List<OrderItemRequest> Items { get; set; } = new();
    public int? CustomerId { get; set; }
    public string? VoucherCode { get; set; }
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.Cash;
    public decimal? CashReceived { get; set; }
    public string? Note { get; set; }
}
