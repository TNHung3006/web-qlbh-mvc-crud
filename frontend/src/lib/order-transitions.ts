import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from "@/types/api";

const FORWARD_TRANSITION: Partial<Record<OrderStatus, OrderStatus>> = {
  Pending: "Confirmed",
  Confirmed: "Packing",
  Packing: "Shipping",
  Shipping: "Completed",
};

export function getAllowedNextOrderStatuses(
  orderStatus: OrderStatus,
  paymentMethod: PaymentMethod,
  paymentStatus: PaymentStatus
): OrderStatus[] {
  if (orderStatus === "Completed" || orderStatus === "Cancelled") {
    return [];
  }

  const next: OrderStatus[] = [];
  const forward = FORWARD_TRANSITION[orderStatus];
  const requiresPrepayment =
    paymentMethod === "VietQR" || paymentMethod === "VNPay";
  const blockedUnpaidOnline = requiresPrepayment && paymentStatus !== "Paid";

  if (forward && !blockedUnpaidOnline) {
    next.push(forward);
  }

  if (orderStatus === "Pending" || orderStatus === "Confirmed") {
    next.push("Cancelled");
  }

  return next;
}

export function canConfirmVietQrPayment(
  paymentMethod: PaymentMethod,
  paymentStatus: PaymentStatus,
  orderStatus: OrderStatus
): boolean {
  return (
    paymentMethod === "VietQR" &&
    paymentStatus === "Pending" &&
    orderStatus !== "Cancelled" &&
    orderStatus !== "Completed"
  );
}

export function canRefundOrder(
  role: UserRole | undefined,
  orderStatus: OrderStatus,
  paymentStatus: PaymentStatus
): boolean {
  return (
    role === "Admin" &&
    paymentStatus === "Paid" &&
    orderStatus !== "Cancelled"
  );
}
