import { describe, expect, it } from "vitest";
import { checkoutFormSchema } from "@/lib/checkout-schema";
import {
  getOrderStatusBadge,
  getPaymentStatusBadge,
} from "@/lib/format";
import type { OrderStatus, PaymentStatus } from "@/types/api";

describe("checkoutFormSchema", () => {
  const validPayload = {
    recipientName: "Nguyễn Văn A",
    recipientPhone: "0905123456",
    provinceId: 56,
    wardId: 101,
    shippingAddress: "123 Lê Lợi",
    paymentMethod: "COD" as const,
    note: "Giao giờ hành chính",
  };

  it("accepts a valid checkout form payload", () => {
    const result = checkoutFormSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
  });

  it("accepts VietQR and VNPay payment methods", () => {
    expect(
      checkoutFormSchema.safeParse({ ...validPayload, paymentMethod: "VietQR" })
        .success
    ).toBe(true);
    expect(
      checkoutFormSchema.safeParse({ ...validPayload, paymentMethod: "VNPay" })
        .success
    ).toBe(true);
  });

  it("rejects invalid Vietnamese phone numbers", () => {
    expect(
      checkoutFormSchema.safeParse({ ...validPayload, recipientPhone: "12345" })
        .success
    ).toBe(false);
    expect(
      checkoutFormSchema.safeParse({
        ...validPayload,
        recipientPhone: "abc090512345",
      }).success
    ).toBe(false);
    expect(
      checkoutFormSchema.safeParse({
        ...validPayload,
        recipientPhone: "01234567890123",
      }).success
    ).toBe(false);
  });

  it("rejects missing provinceId or wardId", () => {
    expect(
      checkoutFormSchema.safeParse({ ...validPayload, provinceId: 0 }).success
    ).toBe(false);
    expect(
      checkoutFormSchema.safeParse({ ...validPayload, wardId: 0 }).success
    ).toBe(false);
  });

  it("rejects empty recipient name or short shipping address", () => {
    expect(
      checkoutFormSchema.safeParse({ ...validPayload, recipientName: " " })
        .success
    ).toBe(false);
    expect(
      checkoutFormSchema.safeParse({ ...validPayload, shippingAddress: "12" })
        .success
    ).toBe(false);
  });
});

describe("Vietnamese order & payment status labels", () => {
  it("maps all 6 OrderStatus values to Vietnamese labels", () => {
    const expected: Record<OrderStatus, string> = {
      Pending: "Chờ xác nhận",
      Confirmed: "Đã xác nhận",
      Packing: "Đang đóng gói",
      Shipping: "Đang giao",
      Completed: "Hoàn tất",
      Cancelled: "Đã hủy",
    };

    for (const [status, label] of Object.entries(expected)) {
      expect(getOrderStatusBadge(status as OrderStatus).label).toBe(label);
    }
  });

  it("maps all 4 PaymentStatus values to Vietnamese labels", () => {
    const expected: Record<PaymentStatus, string> = {
      Pending: "Chưa thanh toán",
      Paid: "Đã thanh toán",
      Failed: "Thanh toán lỗi",
      Refunded: "Đã hoàn tiền",
    };

    for (const [status, label] of Object.entries(expected)) {
      expect(getPaymentStatusBadge(status as PaymentStatus).label).toBe(label);
    }
  });
});
