import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface CartItem {
  productId: number;
  sku: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  unitName: string;
  unitPrice: number;
  salePrice?: number | null;
  maxStock: number;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  updateQuantity: (productId: number, quantity: number) => void;
  removeItem: (productId: number) => void;
  clearCart: () => void;
  effectiveUnitPrice: (item: Pick<CartItem, "unitPrice" | "salePrice">) => number;
  totalItems: () => number;
  subtotal: () => number;
}

function getEffectiveUnitPrice(
  item: Pick<CartItem, "unitPrice" | "salePrice">
): number {
  if (
    item.salePrice != null &&
    item.salePrice >= 0 &&
    item.salePrice < item.unitPrice
  ) {
    return item.salePrice;
  }

  return item.unitPrice;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      drawerOpen: false,

      setDrawerOpen: (open) => set({ drawerOpen: open }),

      addItem: (item, quantity = 1) => {
        if (item.maxStock <= 0 || quantity <= 0) {
          return;
        }

        set((state) => {
          const existing = state.items.find(
            (i) => i.productId === item.productId
          );

          if (existing) {
            const clampedQuantity = Math.min(
              existing.quantity + quantity,
              item.maxStock
            );
            return {
              items: state.items.map((i) =>
                i.productId === item.productId
                  ? { ...i, ...item, quantity: clampedQuantity }
                  : i
              ),
            };
          }

          return {
            items: [
              ...state.items,
              {
                ...item,
                quantity: Math.min(quantity, item.maxStock),
              },
            ],
          };
        });
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          set((state) => ({
            items: state.items.filter((i) => i.productId !== productId),
          }));
          return;
        }

        set((state) => ({
          items: state.items.map((i) => {
            if (i.productId !== productId) {
              return i;
            }
            if (i.maxStock <= 0) {
              return i;
            }
            return {
              ...i,
              quantity: Math.min(quantity, i.maxStock),
            };
          }),
        }));
      },

      removeItem: (productId) =>
        set((state) => ({
          items: state.items.filter((i) => i.productId !== productId),
        })),

      clearCart: () => set({ items: [] }),

      effectiveUnitPrice: (item) => getEffectiveUnitPrice(item),

      totalItems: () =>
        get().items.reduce((sum, item) => sum + item.quantity, 0),

      subtotal: () =>
        get().items.reduce(
          (sum, item) => sum + getEffectiveUnitPrice(item) * item.quantity,
          0
        ),
    }),
    {
      name: "shop-giai-khat-cart",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }),
    }
  )
);
