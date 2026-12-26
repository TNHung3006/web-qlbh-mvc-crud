import { beforeEach, describe, expect, it } from "vitest";
import { usePosStore, type PosProductInput } from "@/stores/pos-store";

const coca: PosProductInput = {
  productId: 1,
  sku: "DRK-COCA-330",
  name: "Coca-Cola Lon 330ml",
  unitName: "Lon",
  imageUrl: "/uploads/products/Coca_Cola.jpg",
  unitPrice: 12_000,
  salePrice: 10_000,
  maxStock: 5,
};

const aquafina: PosProductInput = {
  productId: 2,
  sku: "DRK-AQUA-500",
  name: "Nước suối Aquafina 500ml",
  unitName: "Chai",
  imageUrl: null,
  unitPrice: 6_000,
  salePrice: null,
  maxStock: 20,
};

describe("usePosStore", () => {
  beforeEach(() => {
    usePosStore.getState().resetAllTabs();
  });

  it("calculates subtotal, discountAmount, totalAmount, and changeAmount accurately", () => {
    const store = usePosStore.getState();
    store.addItem(coca, 2); // 2 * 10.000 = 20.000
    store.addItem(aquafina, 3); // 3 * 6.000 = 18.000 => subtotal 38.000
    store.setAppliedVoucher({
      code: "GIAM5K",
      name: "Giảm 5.000 đ",
      discountAmount: 5_000,
      minOrderAmount: 20_000,
    });
    store.setCashReceived(50_000);

    const state = usePosStore.getState();
    expect(state.subtotal()).toBe(38_000);
    expect(state.discountAmount()).toBe(5_000);
    expect(state.totalAmount()).toBe(33_000);
    expect(state.changeAmount()).toBe(17_000);
  });

  it("clamps added and updated quantities strictly to maxStock", () => {
    const store = usePosStore.getState();
    store.addItem(coca, 4);
    store.addItem(coca, 10); // maxStock is 5

    expect(usePosStore.getState().activeTab().items[0].quantity).toBe(5);

    store.updateQuantity(coca.productId, 99);
    expect(usePosStore.getState().activeTab().items[0].quantity).toBe(5);

    store.updateQuantity(coca.productId, 0);
    expect(usePosStore.getState().activeTab().items).toHaveLength(0);
  });

  it("rejects adding products with maxStock <= 0", () => {
    usePosStore.getState().addItem({ ...coca, maxStock: 0 }, 1);
    expect(usePosStore.getState().activeTab().items).toHaveLength(0);
  });

  it("clamps discountAmount so totalAmount never drops below 0", () => {
    const store = usePosStore.getState();
    store.addItem(aquafina, 1); // 6.000
    store.setAppliedVoucher({
      code: "MEGA",
      name: "Giảm 20k",
      discountAmount: 20_000,
      minOrderAmount: 0,
    });

    expect(usePosStore.getState().totalAmount()).toBe(0);
    expect(usePosStore.getState().changeAmount()).toBe(0);
  });

  it("supports multiple independent draft invoice tabs", () => {
    const store = usePosStore.getState();
    store.addItem(coca, 2); // Tab 1: 20.000
    const tab1Id = usePosStore.getState().activeTabId;

    const tab2Id = store.createTab();
    expect(tab2Id).not.toBe(tab1Id);
    expect(usePosStore.getState().activeTab().items).toHaveLength(0);

    store.addItem(aquafina, 5); // Tab 2: 30.000
    expect(usePosStore.getState().subtotal()).toBe(30_000);

    store.switchTab(tab1Id);
    expect(usePosStore.getState().subtotal()).toBe(20_000);

    store.closeTab(tab2Id);
    expect(usePosStore.getState().tabs).toHaveLength(1);
  });
});
