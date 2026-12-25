namespace ShopGiaiKhat.Api.Data.Entities;

public class InventoryTransaction
{
    public int Id { get; set; }
    public int ProductId { get; set; }
    public Product Product { get; set; } = null!;

    public int ChangeQuantity { get; set; }
    public int StockBefore { get; set; }
    public int StockAfter { get; set; }
    public InventoryReason Reason { get; set; }
    public string? ReferenceCode { get; set; }

    public int? CreatedByUserId { get; set; }
    public User? CreatedByUser { get; set; }

    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
