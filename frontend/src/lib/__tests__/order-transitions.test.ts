import { describe, expect, it } from "vitest";
import {
  canConfirmVietQrPayment,
  canRefundOrder,
  getAllowedNextOrderStatuses,
} from "@/lib/order-transitions";

describe("getAllowedNextOrderStatuses", () => {
  it("allows forward flow Pending -> Confirmed -> Packing -> Shipping -> Completed for COD", () => {
    expect(getAllowedNextOrderStatuses("Pending", "COD", "Pending")).toEqual([
      "Confirmed",
      "Cancelled",
    ]);
    expect(getAllowedNextOrderStatuses("Confirmed", "COD", "Pending")).toEqual([
      "Packing",
      "Cancelled",
    ]);
    expect(getAllowedNextOrderStatuses("Packing", "COD", "Pending")).toEqual([
      "Shipping",
    ]);
    expect(getAllowedNextOrderStatuses("Shipping", "COD", "Pending")).toEqual([
      "Completed",
    ]);
    expect(getAllowedNextOrderStatuses("Completed", "COD", "Paid")).toEqual([]);
    expect(getAllowedNextOrderStatuses("Cancelled", "COD", "Pending")).toEqual(
      []
    );
  });

  it("blocks advancing unpaid VietQR/VNPay orders forward until Paid, while still allowing Cancelled", () => {
    expect(getAllowedNextOrderStatuses("Pending", "VietQR", "Pending")).toEqual(
      ["Cancelled"]
    );
    expect(getAllowedNextOrderStatuses("Pending", "VNPay", "Pending")).toEqual([
      "Cancelled",
    ]);
    expect(getAllowedNextOrderStatuses("Pending", "VietQR", "Paid")).toEqual([
      "Confirmed",
      "Cancelled",
    ]);
  });
});

describe("canConfirmVietQrPayment & canRefundOrder", () => {
  it("only allows confirming VietQR payment when Pending and not Cancelled/Completed", () => {
    expect(canConfirmVietQrPayment("VietQR", "Pending", "Pending")).toBe(true);
    expect(canConfirmVietQrPayment("VietQR", "Paid", "Pending")).toBe(false);
    expect(canConfirmVietQrPayment("VietQR", "Pending", "Cancelled")).toBe(
      false
    );
    expect(canConfirmVietQrPayment("COD", "Pending", "Pending")).toBe(false);
  });

  it("restricts Refund strictly to Admin on Paid non-Cancelled orders", () => {
    expect(canRefundOrder("Admin", "Completed", "Paid")).toBe(true);
    expect(canRefundOrder("Admin", "Confirmed", "Paid")).toBe(true);
    expect(canRefundOrder("Cashier", "Completed", "Paid")).toBe(false);
    expect(canRefundOrder("Warehouse", "Completed", "Paid")).toBe(false);
    expect(canRefundOrder("Admin", "Completed", "Pending")).toBe(false);
    expect(canRefundOrder("Admin", "Cancelled", "Refunded")).toBe(false);
  });
});
