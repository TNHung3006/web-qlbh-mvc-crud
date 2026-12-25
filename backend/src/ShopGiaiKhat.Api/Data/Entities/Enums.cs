namespace ShopGiaiKhat.Api.Data.Entities;

public enum UserRole
{
    Admin,
    Cashier,
    Warehouse,
    Customer
}

public enum ProductStatus
{
    Active,
    Inactive,
    OutOfStock
}

public enum DiscountType
{
    Percentage,
    FixedAmount
}

public enum SalesChannel
{
    Online,
    POS
}

public enum PaymentMethod
{
    COD,
    VietQR,
    VNPay,
    Cash
}

public enum PaymentStatus
{
    Pending,
    Paid,
    Failed,
    Refunded
}

public enum OrderStatus
{
    Pending,
    Confirmed,
    Packing,
    Shipping,
    Completed,
    Cancelled
}

public enum PurchaseOrderStatus
{
    Draft,
    Ordered,
    Received,
    Cancelled
}

public enum InventoryReason
{
    PurchaseImport,
    OnlineSale,
    PosSale,
    OrderCancelRestock,
    ManualAdjustment
}
