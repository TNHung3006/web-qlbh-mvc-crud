import { create } from "zustand";
import type { PaymentMethod } from "@/types/api";

export interface PosProductInput {
  productId: number;
  sku: string;
  name: string;
  unitName: string;
  imageUrl?: string | null;
  unitPrice: number;
  salePrice?: number | null;
  maxStock: number;
}

export interface PosCartItem extends PosProductInput {
  quantity: number;
}

export interface PosAppliedVoucher {
  code: string;
  name: string;
  discountAmount: number;
  minOrderAmount: number;
}

export interface PosTab {
  id: string;
  label: string;
  items: PosCartItem[];
  customerId: number | null;
  customerLabel: string;
  appliedVoucher: PosAppliedVoucher | null;
  paymentMethod: Extract<PaymentMethod, "Cash" | "VietQR">;
  cashReceived: number;
  note: string;
}

let tabSequence = 1;

function createEmptyTab(index = tabSequence++): PosTab {
  return {
    id: `pos-tab-${index}`,
    label: `Hóa đơn #${index}`,
    items: [],
    customerId: null,
    customerLabel: "Khách lẻ",
    appliedVoucher: null,
    paymentMethod: "Cash",
    cashReceived: 0,
    note: "",
  };
}

export function getPosEffectivePrice(item: PosProductInput): number {
  if (
    item.salePrice != null &&
    Number.isFinite(item.salePrice) &&
    item.salePrice >= 0 &&
    item.salePrice < item.unitPrice
  ) {
    return item.salePrice;
  }
  return item.unitPrice;
}

interface PosStoreState {
  tabs: PosTab[];
  activeTabId: string;
  activeTab: () => PosTab;
  createTab: () => string;
  switchTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  clearActiveTab: () => void;
  resetAllTabs: () => void;

  addItem: (product: PosProductInput, quantity?: number) => void;
  updateQuantity: (productId: number, quantity: number) => void;
  removeItem: (productId: number) => void;

  setCustomer: (customerId: number | null, label?: string) => void;
  setAppliedVoucher: (voucher: PosAppliedVoucher | null) => void;
  setPaymentMethod: (method: Extract<PaymentMethod, "Cash" | "VietQR">) => void;
  setCashReceived: (amount: number) => void;
  setNote: (note: string) => void;

  subtotal: () => number;
  discountAmount: () => number;
  totalAmount: () => number;
  changeAmount: () => number;
}

function updateActiveTab(
  state: PosStoreState,
  updater: (tab: PosTab) => PosTab
): Partial<PosStoreState> {
  return {
    tabs: state.tabs.map((tab) =>
      tab.id === state.activeTabId ? updater(tab) : tab
    ),
  };
}

const initialTab = createEmptyTab(1);
tabSequence = 2;

export const usePosStore = create<PosStoreState>((set, get) => ({
  tabs: [initialTab],
  activeTabId: initialTab.id,

  activeTab: () => {
    const { tabs, activeTabId } = get();
    return tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  },

  createTab: () => {
    const newTab = createEmptyTab();
    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: newTab.id,
    }));
    return newTab.id;
  },

  switchTab: (tabId) => {
    set((state) => {
      if (!state.tabs.some((t) => t.id === tabId)) return state;
      return { activeTabId: tabId };
    });
  },

  closeTab: (tabId) => {
    set((state) => {
      if (state.tabs.length <= 1) {
        const fresh = createEmptyTab();
        return { tabs: [fresh], activeTabId: fresh.id };
      }
      const nextTabs = state.tabs.filter((t) => t.id !== tabId);
      const nextActiveId =
        state.activeTabId === tabId ? nextTabs[0].id : state.activeTabId;
      return { tabs: nextTabs, activeTabId: nextActiveId };
    });
  },

  clearActiveTab: () => {
    set((state) =>
      updateActiveTab(state, (tab) => ({
        ...tab,
        items: [],
        customerId: null,
        customerLabel: "Khách lẻ",
        appliedVoucher: null,
        paymentMethod: "Cash",
        cashReceived: 0,
        note: "",
      }))
    );
  },

  resetAllTabs: () => {
    tabSequence = 1;
    const fresh = createEmptyTab(tabSequence++);
    set({ tabs: [fresh], activeTabId: fresh.id });
  },

  addItem: (product, quantity = 1) => {
    if (product.maxStock <= 0 || quantity <= 0) return;

    set((state) =>
      updateActiveTab(state, (tab) => {
        const existing = tab.items.find(
          (i) => i.productId === product.productId
        );
        if (existing) {
          const nextQty = Math.min(
            product.maxStock,
            existing.quantity + quantity
          );
          return {
            ...tab,
            items: tab.items.map((i) =>
              i.productId === product.productId
                ? { ...product, quantity: nextQty }
                : i
            ),
          };
        }

        const clampedQty = Math.min(product.maxStock, quantity);
        return {
          ...tab,
          items: [...tab.items, { ...product, quantity: clampedQty }],
        };
      })
    );
  },

  updateQuantity: (productId, quantity) => {
    set((state) =>
      updateActiveTab(state, (tab) => {
        if (quantity <= 0) {
          return {
            ...tab,
            items: tab.items.filter((i) => i.productId !== productId),
          };
        }
        return {
          ...tab,
          items: tab.items.map((i) =>
            i.productId === productId
              ? { ...i, quantity: Math.min(i.maxStock, Math.floor(quantity)) }
              : i
          ),
        };
      })
    );
  },

  removeItem: (productId) => {
    set((state) =>
      updateActiveTab(state, (tab) => ({
        ...tab,
        items: tab.items.filter((i) => i.productId !== productId),
      }))
    );
  },

  setCustomer: (customerId, label) => {
    set((state) =>
      updateActiveTab(state, (tab) => ({
        ...tab,
        customerId,
        customerLabel: label ?? (customerId ? `Khách #${customerId}` : "Khách lẻ"),
      }))
    );
  },

  setAppliedVoucher: (voucher) => {
    set((state) =>
      updateActiveTab(state, (tab) => ({
        ...tab,
        appliedVoucher: voucher,
      }))
    );
  },

  setPaymentMethod: (method) => {
    set((state) =>
      updateActiveTab(state, (tab) => ({
        ...tab,
        paymentMethod: method,
      }))
    );
  },

  setCashReceived: (amount) => {
    const safe = Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : 0;
    set((state) =>
      updateActiveTab(state, (tab) => ({
        ...tab,
        cashReceived: safe,
      }))
    );
  },

  setNote: (note) => {
    set((state) =>
      updateActiveTab(state, (tab) => ({
        ...tab,
        note,
      }))
    );
  },

  subtotal: () => {
    const tab = get().activeTab();
    return tab.items.reduce(
      (sum, item) => sum + getPosEffectivePrice(item) * item.quantity,
      0
    );
  },

  discountAmount: () => {
    const tab = get().activeTab();
    const sub = get().subtotal();
    if (!tab.appliedVoucher) return 0;
    if (sub < tab.appliedVoucher.minOrderAmount) return 0;
    return Math.min(sub, Math.max(0, tab.appliedVoucher.discountAmount));
  },

  totalAmount: () => {
    const sub = get().subtotal();
    const discount = get().discountAmount();
    return Math.max(0, sub - discount);
  },

  changeAmount: () => {
    const tab = get().activeTab();
    const total = get().totalAmount();
    if (tab.paymentMethod !== "Cash") return 0;
    return tab.cashReceived - total;
  },
}));
