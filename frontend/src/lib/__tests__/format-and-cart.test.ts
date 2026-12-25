import { beforeEach, describe, expect, it } from "vitest";
import {
  calcDiscountPercent,
  formatDateTime,
  formatVnd,
  getInventoryReasonLabel,
  getOrderStatusBadge,
  getPaymentMethodLabel,
  getPaymentStatusBadge,
  getPurchaseOrderStatusBadge,
  getUserRoleLabel,
} from "@/lib/format";
import { useCartStore, type CartItem } from "@/stores/cart-store";

const sampleProductA: Omit<CartItem, "quantity"> = {
  productId: 1,
  sku: "COCA-330",
  name: "Coca-Cola Lon 330ml",
  slug: "coca-cola-lon-330ml",
  imageUrl: "/uploads/products/coca.jpg",
  unitName: "Lon",
  unitPrice: 12000,
  salePrice: 9600,
  maxStock: 5,
};

const sampleProductB: Omit<CartItem, "quantity"> = {
  productId: 2,
  sku: "AQUA-500",
  name: "Aquafina Chai 500ml",
  slug: "aquafina-chai-500ml",
  imageUrl: null,
  unitName: "Chai",
  unitPrice: 6000,
  salePrice: null,
  maxStock: 10,
};

describe("format utilities", () => {
  it("formats VNĐ amounts with dot separator and space before đ", () => {
    expect(formatVnd(10500)).toBe("10.500 đ");
    expect(formatVnd(0)).toBe("0 đ");
    expect(formatVnd(1250000)).toBe("1.250.000 đ");
    expect(formatVnd(-5000)).toBe("-5.000 đ");
    expect(formatVnd(10500.7)).toBe("10.501 đ");
  });

  it("calculates discount percent only when salePrice is strictly lower than unitPrice", () => {
    expect(calcDiscountPercent(12000, 9600)).toBe(20);
    expect(calcDiscountPercent(12000, null)).toBeNull();
    expect(calcDiscountPercent(12000, undefined)).toBeNull();
    expect(calcDiscountPercent(12000, 12000)).toBeNull();
    expect(calcDiscountPercent(12000, 15000)).toBeNull();
    expect(calcDiscountPercent(0, 0)).toBeNull();
  });

  it("formats ISO datetime in Asia/Ho_Chi_Minh timezone as dd/MM/yyyy HH:mm", () => {
    expect(formatDateTime("2026-12-25T03:05:00Z")).toBe("25/12/2026 10:05");
  });

  it("provides Vietnamese labels and badge metadata for enums", () => {
    expect(getOrderStatusBadge("Pending").label).toBe("Chờ xác nhận");
    expect(getOrderStatusBadge("Completed").label).toBe("Hoàn tất");
    expect(getPaymentStatusBadge("Paid").label).toBe("Đã thanh toán");
    expect(getPaymentMethodLabel("VietQR")).toBe("Chuyển khoản VietQR");
    expect(getUserRoleLabel("Cashier")).toBe("Thu ngân");
    expect(getPurchaseOrderStatusBadge("Received").label).toBe("Đã nhập kho");
    expect(getInventoryReasonLabel("PurchaseImport")).toBe("Nhập hàng");
  });
});

describe("useCartStore", () => {
  beforeEach(() => {
    localStorage.clear();
    useCartStore.setState({ items: [], drawerOpen: false });
  });

  it("adds items and merges duplicate products while clamping to maxStock", () => {
    const store = useCartStore.getState();
    store.addItem(sampleProductA, 2);
    store.addItem(sampleProductA, 10);

    const state = useCartStore.getState();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].quantity).toBe(5);
    expect(state.totalItems()).toBe(5);
  });

  it("ignores addItem when maxStock <= 0", () => {
    useCartStore.getState().addItem({ ...sampleProductA, maxStock: 0 }, 1);
    expect(useCartStore.getState().items).toHaveLength(0);
  });

  it("updates quantity, clamps to maxStock, and removes item when quantity <= 0", () => {
    const store = useCartStore.getState();
    store.addItem(sampleProductA, 2);
    store.addItem(sampleProductB, 3);

    store.updateQuantity(sampleProductA.productId, 99);
    expect(
      useCartStore.getState().items.find((i) => i.productId === 1)?.quantity
    ).toBe(5);

    store.updateQuantity(sampleProductB.productId, 0);
    expect(useCartStore.getState().items).toHaveLength(1);

    store.updateQuantity(sampleProductA.productId, -2);
    expect(useCartStore.getState().items).toHaveLength(0);
  });

  it("computes effectiveUnitPrice and subtotal using salePrice when lower than unitPrice", () => {
    const store = useCartStore.getState();
    store.addItem(sampleProductA, 2); // 2 * 9600 = 19200
    store.addItem(sampleProductB, 3); // 3 * 6000 = 18000

    const state = useCartStore.getState();
    expect(state.effectiveUnitPrice(state.items[0])).toBe(9600);
    expect(state.effectiveUnitPrice(state.items[1])).toBe(6000);
    expect(state.totalItems()).toBe(5);
    expect(state.subtotal()).toBe(37200);
  });

  it("clears cart and toggles drawer state", () => {
    const store = useCartStore.getState();
    store.addItem(sampleProductA, 1);
    store.setDrawerOpen(true);
    expect(useCartStore.getState().drawerOpen).toBe(true);

    store.clearCart();
    expect(useCartStore.getState().items).toHaveLength(0);
    expect(useCartStore.getState().subtotal()).toBe(0);
  });

  it("persists cart items to localStorage under shop-giai-khat-cart", () => {
    useCartStore.getState().addItem(sampleProductA, 2);
    const raw = localStorage.getItem("shop-giai-khat-cart");
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.items).toHaveLength(1);
    expect(parsed.state.items[0].productId).toBe(1);
    expect(parsed.state.items[0].quantity).toBe(2);
  });
});
