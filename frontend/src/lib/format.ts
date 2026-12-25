import type {
  InventoryReason,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PurchaseOrderStatus,
  UserRole,
} from "@/types/api";

export interface StatusBadgeMeta {
  label: string;
  variant:
    | "default"
    | "accent"
    | "success"
    | "warning"
    | "info"
    | "destructive"
    | "secondary"
    | "outline";
}

export function formatVnd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return "0 đ";
  }

  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  return `${sign}${formatted} đ`;
}

const vnDateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDateTime(iso: string): string {
  if (!iso) {
    return "";
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = vnDateTimeFormatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("day")}/${get("month")}/${get("year")} ${hour}:${get("minute")}`;
}

export function calcDiscountPercent(
  unitPrice: number,
  salePrice?: number | null
): number | null {
  if (
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0 ||
    salePrice == null ||
    !Number.isFinite(salePrice) ||
    salePrice < 0 ||
    salePrice >= unitPrice
  ) {
    return null;
  }

  return Math.round(((unitPrice - salePrice) / unitPrice) * 100);
}

const ORDER_STATUS_MAP: Record<OrderStatus, StatusBadgeMeta> = {
  Pending: { label: "Chờ xác nhận", variant: "warning" },
  Confirmed: { label: "Đã xác nhận", variant: "info" },
  Packing: { label: "Đang đóng gói", variant: "info" },
  Shipping: { label: "Đang giao", variant: "accent" },
  Completed: { label: "Hoàn tất", variant: "success" },
  Cancelled: { label: "Đã hủy", variant: "destructive" },
};

const PAYMENT_STATUS_MAP: Record<PaymentStatus, StatusBadgeMeta> = {
  Pending: { label: "Chưa thanh toán", variant: "warning" },
  Paid: { label: "Đã thanh toán", variant: "success" },
  Failed: { label: "Thanh toán lỗi", variant: "destructive" },
  Refunded: { label: "Đã hoàn tiền", variant: "secondary" },
};

const PAYMENT_METHOD_MAP: Record<PaymentMethod, string> = {
  COD: "Thanh toán khi nhận hàng (COD)",
  VietQR: "Chuyển khoản VietQR",
  VNPay: "Cổng VNPay",
  Cash: "Tiền mặt",
};

const USER_ROLE_MAP: Record<UserRole, string> = {
  Admin: "Quản trị viên",
  Cashier: "Thu ngân",
  Warehouse: "Thủ kho",
  Customer: "Khách hàng",
};

const PURCHASE_ORDER_STATUS_MAP: Record<PurchaseOrderStatus, StatusBadgeMeta> =
  {
    Draft: { label: "Bản nháp", variant: "secondary" },
    Ordered: { label: "Đã đặt hàng", variant: "info" },
    Received: { label: "Đã nhập kho", variant: "success" },
    Cancelled: { label: "Đã hủy", variant: "destructive" },
  };

const INVENTORY_REASON_MAP: Record<InventoryReason, string> = {
  PurchaseImport: "Nhập hàng",
  OnlineSale: "Bán online",
  PosSale: "Bán tại quầy",
  OrderCancelRestock: "Hoàn tồn hủy đơn",
  ManualAdjustment: "Điều chỉnh thủ công",
};

export function getOrderStatusBadge(status: OrderStatus): StatusBadgeMeta {
  return ORDER_STATUS_MAP[status] ?? { label: status, variant: "secondary" };
}

export function getPaymentStatusBadge(status: PaymentStatus): StatusBadgeMeta {
  return PAYMENT_STATUS_MAP[status] ?? { label: status, variant: "secondary" };
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_MAP[method] ?? method;
}

export function getUserRoleLabel(role: UserRole): string {
  return USER_ROLE_MAP[role] ?? role;
}

export function getPurchaseOrderStatusBadge(
  status: PurchaseOrderStatus
): StatusBadgeMeta {
  return (
    PURCHASE_ORDER_STATUS_MAP[status] ?? { label: status, variant: "secondary" }
  );
}

export function getInventoryReasonLabel(reason: InventoryReason): string {
  return INVENTORY_REASON_MAP[reason] ?? reason;
}
