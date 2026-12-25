namespace ShopGiaiKhat.Api.Data.Entities;

public class SalesOrder
{
    public int Id { get; set; }
    public string OrderCode { get; set; } = string.Empty;
    public SalesChannel Channel { get; set; }

    public int? CustomerId { get; set; }
    public User? Customer { get; set; }

    public int? StaffId { get; set; }
    public User? Staff { get; set; }

    public string RecipientName { get; set; } = string.Empty;
    public string RecipientPhone { get; set; } = string.Empty;
    public string? ShippingAddress { get; set; }
    public int? WardId { get; set; }
    public Ward? Ward { get; set; }
    public string? Note { get; set; }

    public decimal Subtotal { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal ShippingFee { get; set; }
    public decimal TotalAmount { get; set; }

    public int? VoucherId { get; set; }
    public Voucher? Voucher { get; set; }
    public string? VoucherCodeSnapshot { get; set; }

    public PaymentMethod PaymentMethod { get; set; }
    public PaymentStatus PaymentStatus { get; set; } = PaymentStatus.Pending;
    public string? PaymentTransactionRef { get; set; }
    public DateTime? PaymentExpiresAt { get; set; }
    public DateTime? PaidAt { get; set; }
    public DateTime? CompletedAt { get; set; }

    public OrderStatus OrderStatus { get; set; } = OrderStatus.Pending;
    public string? CancelReason { get; set; }

    public decimal? CashReceived { get; set; }
    public decimal? ChangeAmount { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<SalesOrderItem> Items { get; set; } = new List<SalesOrderItem>();
}
