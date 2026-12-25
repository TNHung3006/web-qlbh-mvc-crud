using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.DTOs.Inventory;

namespace ShopGiaiKhat.Api.Services.Inventory;

public interface IPurchaseOrderService
{
    Task<PagedResult<PurchaseOrderDto>> GetPurchaseOrdersAsync(
        PurchaseOrderQueryParams query,
        CancellationToken ct = default);

    Task<PurchaseOrderDto> GetPurchaseOrderByIdAsync(
        int id,
        CancellationToken ct = default);

    Task<PurchaseOrderDto> CreatePurchaseOrderAsync(
        int staffId,
        CreatePurchaseOrderRequest request,
        CancellationToken ct = default);

    Task<PurchaseOrderDto> ReceivePurchaseOrderAsync(
        int id,
        int staffId,
        CancellationToken ct = default);

    Task<PurchaseOrderDto> CancelPurchaseOrderAsync(
        int id,
        CancellationToken ct = default);

    Task<PagedResult<InventoryTransactionDto>> GetInventoryTransactionsAsync(
        InventoryTransactionQueryParams query,
        CancellationToken ct = default);

    Task<IReadOnlyList<LowStockProductDto>> GetLowStockProductsAsync(
        CancellationToken ct = default);

    Task<InventoryTransactionDto> AdjustInventoryAsync(
        int staffId,
        AdjustInventoryRequest request,
        CancellationToken ct = default);
}
