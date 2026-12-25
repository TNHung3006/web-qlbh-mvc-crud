using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.DTOs.Orders;

public sealed class OrderItemRequest
{
    public int ProductId { get; set; }
    public int Quantity { get; set; }
}

public sealed class CreateOnlineOrderRequest
{
    public string RecipientName { get; set; } = string.Empty;
    public string RecipientPhone { get; set; } = string.Empty;
    public string ShippingAddress { get; set; } = string.Empty;
    public int WardId { get; set; }
    public string? Note { get; set; }
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.COD;
    public string? VoucherCode { get; set; }
    public List<OrderItemRequest> Items { get; set; } = new();
}

public sealed class CancelOrderRequest
{
    public string? Reason { get; set; }
}

public sealed class RefundOrderRequest
{
    public string Reason { get; set; } = string.Empty;
}

public sealed class UpdateOrderStatusRequest
{
    public OrderStatus Status { get; set; }
    public string? CancelReason { get; set; }
}

public sealed class ConfirmPaymentRequest
{
    public string? TransactionRef { get; set; }
}

public sealed class OrderQueryParams
{
    public string? Search { get; set; }
    public OrderStatus? OrderStatus { get; set; }
    public PaymentStatus? PaymentStatus { get; set; }
    public SalesChannel? Channel { get; set; }
    public PaymentMethod? PaymentMethod { get; set; }
    public DateTime? FromDate { get; set; }
    public DateTime? ToDate { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

/// <summary>
/// Public/Staff order item projection. Intentionally omits CostPriceSnapshot so neither
/// Customer nor Cashier can view cost or margin data.
/// </summary>
public sealed class SalesOrderItemDto
{
    public int Id { get; init; }
    public int ProductId { get; init; }
    public string ProductNameSnapshot { get; init; } = string.Empty;
    public string UnitNameSnapshot { get; init; } = string.Empty;
    public decimal UnitPriceSnapshot { get; init; }
    public int Quantity { get; init; }
    public decimal LineTotal { get; init; }
}

/// <summary>
/// Order projection shared by Customer and Cashier/Admin endpoints. Never exposes CostPriceSnapshot.
/// </summary>
public sealed class SalesOrderDto
{
    public int Id { get; init; }
    public string OrderCode { get; init; } = string.Empty;
    public SalesChannel Channel { get; init; }
    public int? CustomerId { get; init; }
    public int? StaffId { get; init; }
    public string RecipientName { get; init; } = string.Empty;
    public string RecipientPhone { get; init; } = string.Empty;
    public string? ShippingAddress { get; init; }
    public int? WardId { get; init; }
    public string? WardName { get; init; }
    public string? ProvinceName { get; init; }
    public string? Note { get; init; }
    public decimal Subtotal { get; init; }
    public decimal DiscountAmount { get; init; }
    public decimal ShippingFee { get; init; }
    public decimal TotalAmount { get; init; }
    public int? VoucherId { get; init; }
    public string? VoucherCodeSnapshot { get; init; }
    public PaymentMethod PaymentMethod { get; init; }
    public PaymentStatus PaymentStatus { get; init; }
    public string? PaymentTransactionRef { get; init; }
    public DateTime? PaymentExpiresAt { get; init; }
    public DateTime? PaidAt { get; init; }
    public DateTime? CompletedAt { get; init; }
    public OrderStatus OrderStatus { get; init; }
    public string? CancelReason { get; init; }
    public decimal? CashReceived { get; init; }
    public decimal? ChangeAmount { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }
    public IReadOnlyList<SalesOrderItemDto> Items { get; init; } = Array.Empty<SalesOrderItemDto>();
}
