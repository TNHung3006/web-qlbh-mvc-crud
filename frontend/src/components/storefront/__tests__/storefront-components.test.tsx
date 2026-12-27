import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ProductCard } from "@/components/storefront/ProductCard";
import {
  CartDrawer,
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_FEE,
  calcShippingProgress,
} from "@/components/storefront/CartDrawer";
import { useCartStore } from "@/stores/cart-store";
import type { ProductDto } from "@/types/api";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const baseProduct: ProductDto = {
  id: 1,
  sku: "COCA-330",
  name: "Coca-Cola Lon 330ml",
  slug: "coca-cola-lon-330ml",
  description: "Nước ngọt có gas mát lạnh",
  unitPrice: 12000,
  salePrice: null,
  effectivePrice: 12000,
  isOnSale: false,
  stockQuantity: 25,
  imageUrl: "/uploads/products/Coca_Cola.jpg",
  status: "Active",
  categoryId: 1,
  categoryName: "Nước ngọt có gas",
  categorySlug: "nuoc-ngot-co-gas",
  groupId: 1,
  groupName: "Nước ngọt",
  brandId: 1,
  brandName: "Coca-Cola",
  unitId: 1,
  unitName: "Lon",
  soldCount: 15,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

describe("ProductCard", () => {
  beforeEach(() => {
    localStorage.clear();
    useCartStore.setState({ items: [], drawerOpen: false });
  });

  it("does NOT render a discount badge or strikethrough price when salePrice is null", () => {
    const { container } = render(<ProductCard product={baseProduct} />);

    expect(screen.getByText("Coca-Cola Lon 330ml")).toBeInTheDocument();
    expect(screen.getByText("12.000 đ")).toBeInTheDocument();
    expect(screen.queryByText(/-\d+%/)).not.toBeInTheDocument();
    expect(container.querySelector(".line-through")).toBeNull();
  });

  it("does NOT render a discount badge when salePrice is equal to or higher than unitPrice", () => {
    const { container } = render(
      <ProductCard
        product={{
          ...baseProduct,
          salePrice: 15000,
          effectivePrice: 12000,
          isOnSale: false,
        }}
      />
    );

    expect(screen.queryByText(/-\d+%/)).not.toBeInTheDocument();
    expect(container.querySelector(".line-through")).toBeNull();
  });

  it("renders real -20% badge and strikethrough unitPrice when salePrice < unitPrice", () => {
    const { container } = render(
      <ProductCard
        product={{
          ...baseProduct,
          salePrice: 9600,
          effectivePrice: 9600,
          isOnSale: true,
        }}
      />
    );

    expect(screen.getByText("-20%")).toBeInTheDocument();
    expect(screen.getByText("9.600 đ")).toBeInTheDocument();
    const struck = container.querySelector(".line-through");
    expect(struck).not.toBeNull();
    expect(struck).toHaveTextContent("12.000 đ");
  });

  it("shows 'Còn ít' pill when stockQuantity is between 1 and 10", () => {
    render(<ProductCard product={{ ...baseProduct, stockQuantity: 5 }} />);
    expect(screen.getByText("Còn ít")).toBeInTheDocument();
  });

  it("shows 'Hết hàng' pill and disables add-to-cart button when stockQuantity === 0", () => {
    render(<ProductCard product={{ ...baseProduct, stockQuantity: 0 }} />);

    const badges = screen.getAllByText("Hết hàng");
    expect(badges.length).toBeGreaterThanOrEqual(1);
    const btn = screen.getByRole("button", { name: /Hết hàng|Thêm vào giỏ/i });
    expect(btn).toBeDisabled();
  });

  it("adds product to cart store when clicking '+ Thêm vào giỏ'", () => {
    render(<ProductCard product={baseProduct} />);

    fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/i }));
    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].productId).toBe(baseProduct.id);
    expect(items[0].quantity).toBe(1);
  });

  it("shows temporary 'Đã thêm' feedback after clicking and resets cleanly", () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(<ProductCard product={baseProduct} />);
      fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/i }));
      expect(screen.getByRole("button", { name: /Đã thêm/i })).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(1300);
      });
      expect(
        screen.getByRole("button", { name: /Thêm vào giỏ/i })
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/i }));
      unmount();
      act(() => {
        vi.advanceTimersByTime(1500);
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("calcShippingProgress", () => {
  it("exposes expected constants", () => {
    expect(FREE_SHIPPING_THRESHOLD).toBe(200_000);
    expect(STANDARD_SHIPPING_FEE).toBe(20_000);
  });

  it("returns 0% progress and full fee when subtotal is 0", () => {
    expect(calcShippingProgress(0)).toEqual({
      threshold: 200_000,
      remaining: 200_000,
      progressPercent: 0,
      isFreeShipping: false,
      shippingFee: 20_000,
    });
  });

  it("calculates remaining amount and percent below 200.000 đ", () => {
    expect(calcShippingProgress(120_000)).toEqual({
      threshold: 200_000,
      remaining: 80_000,
      progressPercent: 60,
      isFreeShipping: false,
      shippingFee: 20_000,
    });
  });

  it("clamps negative subtotals safely to 0%", () => {
    expect(calcShippingProgress(-5000)).toEqual({
      threshold: 200_000,
      remaining: 200_000,
      progressPercent: 0,
      isFreeShipping: false,
      shippingFee: 20_000,
    });
  });

  it("marks free shipping when subtotal equals or exceeds 200.000 đ", () => {
    expect(calcShippingProgress(200_000)).toEqual({
      threshold: 200_000,
      remaining: 0,
      progressPercent: 100,
      isFreeShipping: true,
      shippingFee: 0,
    });
    expect(calcShippingProgress(350_000)).toEqual({
      threshold: 200_000,
      remaining: 0,
      progressPercent: 100,
      isFreeShipping: true,
      shippingFee: 0,
    });
  });
});

describe("CartDrawer free shipping bar and controls", () => {
  beforeEach(() => {
    localStorage.clear();
    useCartStore.setState({ items: [], drawerOpen: true });
  });

  it("shows remaining amount needed for free shipping when subtotal < 200.000 đ", () => {
    useCartStore.setState({
      drawerOpen: true,
      items: [
        {
          productId: 1,
          sku: "COCA-330",
          name: "Coca-Cola Lon 330ml",
          slug: "coca-cola-lon-330ml",
          imageUrl: "/uploads/products/Coca_Cola.jpg",
          unitName: "Lon",
          unitPrice: 12000,
          salePrice: null,
          maxStock: 5,
          quantity: 5, // 60.000 đ
        },
      ],
    });

    render(<CartDrawer />);
    expect(screen.getByText(/140\.000 đ/)).toBeInTheDocument();
    expect(screen.getByText(/miễn phí vận chuyển/i)).toBeInTheDocument();

    const incBtn = screen.getByRole("button", { name: "Tăng số lượng" });
    expect(incBtn).toBeDisabled();

    const checkoutLink = screen.getByRole("link", { name: /Tiến hành thanh toán/i });
    expect(checkoutLink).toHaveAttribute("href", "/checkout");
  });

  it("shows free shipping unlocked message when subtotal >= 200.000 đ", () => {
    useCartStore.setState({
      drawerOpen: true,
      items: [
        {
          productId: 2,
          sku: "THUNG-COCA",
          name: "Thùng Coca-Cola 24 lon",
          slug: "thung-coca-cola-24-lon",
          imageUrl: null,
          unitName: "Thùng",
          unitPrice: 220000,
          salePrice: null,
          maxStock: 10,
          quantity: 1,
        },
      ],
    });

    render(<CartDrawer />);
    expect(
      screen.getByText(/Bạn đã được miễn phí vận chuyển/i)
    ).toBeInTheDocument();
  });

  it("allows removing an item from the cart drawer", () => {
    useCartStore.setState({
      drawerOpen: true,
      items: [
        {
          productId: 1,
          sku: "COCA-330",
          name: "Coca-Cola Lon 330ml",
          slug: "coca-cola-lon-330ml",
          imageUrl: null,
          unitName: "Lon",
          unitPrice: 12000,
          salePrice: null,
          maxStock: 10,
          quantity: 2,
        },
      ],
    });

    render(<CartDrawer />);
    fireEvent.click(screen.getByRole("button", { name: "Xóa sản phẩm" }));
    expect(useCartStore.getState().items).toHaveLength(0);
  });
});
