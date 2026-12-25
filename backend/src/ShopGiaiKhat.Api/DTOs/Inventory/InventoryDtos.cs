using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.DTOs.Inventory;

public sealed class PurchaseOrderQueryParams
{
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 20;
    public PurchaseOrderStatus? Status { get; init; }
    public int? SupplierId { get; init; }
    public string? Search { get; init; }
}

public sealed class CreatePurchaseOrderRequest
{
    public int SupplierId { get; init; }
    public PurchaseOrderStatus? Status { get; init; }
    public string? Note { get; init; }
    public List<CreatePurchaseOrderItemRequest> Items { get; init; } = new();
}

public sealed class CreatePurchaseOrderItemRequest
{
    public int ProductId { get; init; }
    public int Quantity { get; init; }
    public decimal ImportUnitPrice { get; init; }
}

public sealed record PurchaseOrderDto(
    int Id,
    string OrderCode,
    int SupplierId,
    string SupplierName,
    int StaffId,
    string StaffName,
    PurchaseOrderStatus Status,
    decimal TotalAmount,
    string? Note,
    DateTime? ReceivedAt,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    IReadOnlyList<PurchaseOrderItemDto> Items);

public sealed record PurchaseOrderItemDto(
    int Id,
    int ProductId,
    string ProductSku,
    string ProductName,
    string UnitName,
    int Quantity,
    decimal ImportUnitPrice,
    decimal LineTotal);

public sealed class InventoryTransactionQueryParams
{
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 20;
    public int? ProductId { get; init; }
    public InventoryReason? Reason { get; init; }
    public DateTime? From { get; init; }
    public DateTime? To { get; init; }
}

public sealed record InventoryTransactionDto(
    int Id,
    int ProductId,
    string ProductSku,
    string ProductName,
    int ChangeQuantity,
    int StockBefore,
    int StockAfter,
    InventoryReason Reason,
    string? ReferenceCode,
    int? CreatedByUserId,
    string? CreatedByUserName,
    string? Note,
    DateTime CreatedAt);

public sealed record LowStockProductDto(
    int Id,
    string Sku,
    string Name,
    string UnitName,
    int StockQuantity,
    int LowStockThreshold,
    ProductStatus Status);

public sealed class AdjustInventoryRequest
{
    public int ProductId { get; init; }
    public int DeltaQuantity { get; init; }
    public string Note { get; init; } = string.Empty;
}
