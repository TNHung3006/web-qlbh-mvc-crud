// ============================================================================
// Common envelopes & error shapes (aligned 1-1 with ShopGiaiKhat.Api)
// ============================================================================

export interface ApiResponse<T> {
  success: boolean;
  message?: string | null;
  data?: T | null;
  errors?: string[] | null;
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string[]>;
}

// ============================================================================
// Enums (serialized as strings via JsonStringEnumConverter)
// ============================================================================

export type UserRole = "Admin" | "Cashier" | "Warehouse" | "Customer";
export type ProductStatus = "Active" | "Inactive" | "OutOfStock";
export type DiscountType = "Percentage" | "FixedAmount";
export type SalesChannel = "Online" | "POS";
export type PaymentMethod = "COD" | "VietQR" | "VNPay" | "Cash";
export type PaymentStatus = "Pending" | "Paid" | "Failed" | "Refunded";
export type OrderStatus =
  | "Pending"
  | "Confirmed"
  | "Packing"
  | "Shipping"
  | "Completed"
  | "Cancelled";
export type PurchaseOrderStatus =
  | "Draft"
  | "Ordered"
  | "Received"
  | "Cancelled";
export type InventoryReason =
  | "PurchaseImport"
  | "OnlineSale"
  | "PosSale"
  | "OrderCancelRestock"
  | "ManualAdjustment";

// ============================================================================
// Auth & Users DTOs
// ============================================================================

export interface RegisterRequest {
  username: string;
  password: string;
  fullName: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  wardId?: number | null;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RefreshTokenRequest {
  refreshToken?: string | null;
}

export interface UpdateProfileRequest {
  fullName: string;
  phone: string;
  email?: string | null;
  avatarUrl?: string | null;
  address?: string | null;
  wardId?: number | null;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UserProfileDto {
  id: number;
  username: string;
  fullName: string;
  phone: string;
  email?: string | null;
  avatarUrl?: string | null;
  role: UserRole;
  address?: string | null;
  wardId?: number | null;
  wardName?: string | null;
  provinceId?: number | null;
  provinceName?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface AuthTokensResult {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: UserProfileDto;
}

export interface CreateStaffRequest {
  username: string;
  password: string;
  fullName: string;
  phone: string;
  email?: string | null;
  role: UserRole;
  address?: string | null;
  wardId?: number | null;
  isActive?: boolean;
}

export interface UpdateStaffRequest {
  fullName: string;
  phone: string;
  email?: string | null;
  role: UserRole;
  address?: string | null;
  wardId?: number | null;
  isActive: boolean;
  newPassword?: string | null;
}

export interface StaffListItemDto {
  id: number;
  username: string;
  fullName: string;
  phone: string;
  email?: string | null;
  avatarUrl?: string | null;
  role: UserRole;
  address?: string | null;
  wardId?: number | null;
  wardName?: string | null;
  provinceId?: number | null;
  provinceName?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerListItemDto {
  id: number;
  username: string;
  fullName: string;
  phone: string;
  email?: string | null;
  avatarUrl?: string | null;
  address?: string | null;
  wardId?: number | null;
  wardName?: string | null;
  provinceId?: number | null;
  provinceName?: string | null;
  isActive: boolean;
  createdAt: string;
}

// ============================================================================
// Geography & Catalog DTOs
// ============================================================================

export interface ProvinceDto {
  id: number;
  code: string;
  name: string;
}

export interface WardDto {
  id: number;
  name: string;
  provinceId: number;
}

export interface CountryDto {
  code: string;
  name: string;
}

export interface ProductGroupDto {
  id: number;
  name: string;
  slug: string;
  displayOrder: number;
}

export interface CreateProductGroupRequest {
  name: string;
  slug?: string | null;
  displayOrder?: number;
}

export interface UpdateProductGroupRequest {
  name: string;
  slug?: string | null;
  displayOrder?: number;
}

export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
  productGroupId: number;
  productGroupName: string;
}

export interface CreateCategoryRequest {
  name: string;
  slug?: string | null;
  productGroupId: number;
}

export interface UpdateCategoryRequest {
  name: string;
  slug?: string | null;
  productGroupId: number;
}

export interface BrandDto {
  id: number;
  name: string;
  countryCode: string;
  countryName: string;
}

export interface CreateBrandRequest {
  name: string;
  countryCode: string;
}

export interface UpdateBrandRequest {
  name: string;
  countryCode: string;
}

export interface UnitDto {
  id: number;
  name: string;
}

export interface CreateUnitRequest {
  name: string;
}

export interface UpdateUnitRequest {
  name: string;
}

export interface SupplierDto {
  id: number;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  wardId?: number | null;
  wardName?: string | null;
  provinceId?: number | null;
  provinceName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplierRequest {
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  wardId?: number | null;
}

export interface UpdateSupplierRequest {
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  wardId?: number | null;
}

export interface ProductQueryParams {
  search?: string;
  groupId?: number;
  categoryId?: number;
  brandId?: number;
  minPrice?: number;
  maxPrice?: number;
  onSaleOnly?: boolean;
  inStockOnly?: boolean;
  status?: ProductStatus;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface ProductDto {
  id: number;
  sku: string;
  name: string;
  slug: string;
  description?: string | null;
  unitPrice: number;
  salePrice?: number | null;
  effectivePrice: number;
  isOnSale: boolean;
  stockQuantity: number;
  imageUrl?: string | null;
  status: ProductStatus;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  groupId: number;
  groupName: string;
  brandId: number;
  brandName: string;
  unitId: number;
  unitName: string;
  soldCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDetailDto extends ProductDto {
  relatedProducts: ProductDto[];
}

export interface ProductAdminDto extends ProductDto {
  costPrice: number;
  lowStockThreshold: number;
}

export interface CreateProductRequest {
  sku: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  unitPrice: number;
  salePrice?: number | null;
  costPrice: number;
  stockQuantity: number;
  lowStockThreshold?: number;
  imageUrl?: string | null;
  status?: ProductStatus;
  categoryId: number;
  brandId: number;
  unitId: number;
}

export interface UpdateProductRequest {
  sku: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  unitPrice: number;
  salePrice?: number | null;
  costPrice: number;
  lowStockThreshold?: number;
  imageUrl?: string | null;
  status?: ProductStatus;
  categoryId: number;
  brandId: number;
  unitId: number;
}

export interface ProductImageUploadResponse {
  id: number;
  imageUrl: string;
}

// ============================================================================
// Voucher DTOs
// ============================================================================

export interface VoucherDto {
  id: number;
  code: string;
  name: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount: number;
  usageLimit?: number | null;
  usageLimitPerUser?: number | null;
  usedCount: number;
  startAt: string;
  endAt: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VoucherQueryParams {
  search?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}

export interface CreateVoucherRequest {
  code: string;
  name: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount: number;
  usageLimit?: number | null;
  usageLimitPerUser?: number | null;
  startAt: string;
  endAt: string;
  isActive?: boolean;
}

export interface UpdateVoucherRequest {
  code: string;
  name: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount: number;
  usageLimit?: number | null;
  usageLimitPerUser?: number | null;
  startAt: string;
  endAt: string;
  isActive?: boolean;
}

export interface PreviewVoucherRequest {
  code: string;
  subtotal: number;
}

export interface VoucherPreviewDto {
  voucherId: number;
  code: string;
  name: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount: number;
  subtotal: number;
  discountAmount: number;
  finalSubtotal: number;
}

// ============================================================================
// Order & POS DTOs
// ============================================================================

export interface OrderItemRequest {
  productId: number;
  quantity: number;
}

export interface CreateOnlineOrderRequest {
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  wardId: number;
  note?: string | null;
  paymentMethod: PaymentMethod;
  voucherCode?: string | null;
  items: OrderItemRequest[];
}

export interface CancelOrderRequest {
  reason?: string | null;
}

export interface RefundOrderRequest {
  reason: string;
}

export interface UpdateOrderStatusRequest {
  status: OrderStatus;
  cancelReason?: string | null;
}

export interface ConfirmPaymentRequest {
  transactionRef?: string | null;
}

export interface OrderQueryParams {
  search?: string;
  orderStatus?: OrderStatus;
  paymentStatus?: PaymentStatus;
  channel?: SalesChannel;
  paymentMethod?: PaymentMethod;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

export interface SalesOrderItemDto {
  id: number;
  productId: number;
  productNameSnapshot: string;
  unitNameSnapshot: string;
  unitPriceSnapshot: number;
  quantity: number;
  lineTotal: number;
}

export interface SalesOrderDto {
  id: number;
  orderCode: string;
  channel: SalesChannel;
  customerId?: number | null;
  staffId?: number | null;
  recipientName: string;
  recipientPhone: string;
  shippingAddress?: string | null;
  wardId?: number | null;
  wardName?: string | null;
  provinceName?: string | null;
  note?: string | null;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  voucherId?: number | null;
  voucherCodeSnapshot?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentTransactionRef?: string | null;
  paymentExpiresAt?: string | null;
  paidAt?: string | null;
  completedAt?: string | null;
  orderStatus: OrderStatus;
  cancelReason?: string | null;
  cashReceived?: number | null;
  changeAmount?: number | null;
  createdAt: string;
  updatedAt: string;
  items: SalesOrderItemDto[];
}

export interface PosCheckoutRequest {
  items: OrderItemRequest[];
  customerId?: number | null;
  voucherCode?: string | null;
  paymentMethod: PaymentMethod;
  cashReceived?: number | null;
  note?: string | null;
}

// ============================================================================
// Payment DTOs
// ============================================================================

export interface VietQrInfoDto {
  orderCode: string;
  amount: number;
  bankId: string;
  accountNo: string;
  accountName: string;
  template: string;
  qrUrl: string;
  expiresAt?: string | null;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
}

export interface VnpayCreateResultDto {
  paymentUrl: string;
  isMock: boolean;
  orderCode: string;
  amount: number;
  expiresAt?: string | null;
}

export interface VnpayMockSignRequest {
  orderCode: string;
  success?: boolean;
  responseCode?: string | null;
  transactionStatus?: string | null;
  transactionNo?: string | null;
}

export interface VnpayMockSignResultDto {
  callbackUrl: string;
  ipnUrl: string;
}

// ============================================================================
// Inventory & Purchase Order DTOs
// ============================================================================

export interface PurchaseOrderQueryParams {
  page?: number;
  pageSize?: number;
  status?: PurchaseOrderStatus;
  supplierId?: number;
  search?: string;
}

export interface CreatePurchaseOrderItemRequest {
  productId: number;
  quantity: number;
  importUnitPrice: number;
}

export interface CreatePurchaseOrderRequest {
  supplierId: number;
  status?: PurchaseOrderStatus | null;
  note?: string | null;
  items: CreatePurchaseOrderItemRequest[];
}

export interface PurchaseOrderItemDto {
  id: number;
  productId: number;
  productSku: string;
  productName: string;
  unitName: string;
  quantity: number;
  importUnitPrice: number;
  lineTotal: number;
}

export interface PurchaseOrderDto {
  id: number;
  orderCode: string;
  supplierId: number;
  supplierName: string;
  staffId: number;
  staffName: string;
  status: PurchaseOrderStatus;
  totalAmount: number;
  note?: string | null;
  receivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  items: PurchaseOrderItemDto[];
}

export interface InventoryTransactionQueryParams {
  page?: number;
  pageSize?: number;
  productId?: number;
  reason?: InventoryReason;
  from?: string;
  to?: string;
}

export interface InventoryTransactionDto {
  id: number;
  productId: number;
  productSku: string;
  productName: string;
  changeQuantity: number;
  stockBefore: number;
  stockAfter: number;
  reason: InventoryReason;
  referenceCode?: string | null;
  createdByUserId?: number | null;
  createdByUserName?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface LowStockProductDto {
  id: number;
  sku: string;
  name: string;
  unitName: string;
  stockQuantity: number;
  lowStockThreshold: number;
  status: ProductStatus;
}

export interface AdjustInventoryRequest {
  productId: number;
  deltaQuantity: number;
  note: string;
}

// ============================================================================
// Report DTOs
// ============================================================================

export interface ReportTimeSeriesPointDto {
  period: string;
  revenue: number;
  orderCount: number;
  cost?: number | null;
  grossProfit?: number | null;
}

export interface TopProductReportDto {
  productId: number;
  productName: string;
  unitName: string;
  quantitySold: number;
  revenue: number;
  cost?: number | null;
  grossProfit?: number | null;
}

export interface LowStockSummaryDto {
  productId: number;
  sku: string;
  name: string;
  unitName: string;
  stockQuantity: number;
  lowStockThreshold: number;
  status: ProductStatus;
}

export interface RecentOrderReportDto {
  id: number;
  orderCode: string;
  channel: SalesChannel;
  recipientName: string;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  completedAt?: string | null;
  createdAt: string;
}

export interface DashboardReportDto {
  fromUtc: string;
  toUtc: string;
  groupBy: string;
  totalRevenue: number;
  totalOrders: number;
  onlineOrders: number;
  posOrders: number;
  averageOrderValue: number;
  totalCost?: number | null;
  grossProfit?: number | null;
  profitMarginPercent?: number | null;
  lowStockCount: number;
  timeSeries: ReportTimeSeriesPointDto[];
  topProducts: TopProductReportDto[];
  lowStockProducts: LowStockSummaryDto[];
  recentOrders: RecentOrderReportDto[];
}

export interface ReportOrderDetailRow {
  orderCode: string;
  channel: SalesChannel;
  recipientName: string;
  completedAt: string;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  totalCost: number;
  grossProfit: number;
}

export interface ExportReportData {
  summary: DashboardReportDto;
  orders: ReportOrderDetailRow[];
}
