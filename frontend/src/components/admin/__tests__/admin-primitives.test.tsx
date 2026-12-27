import { describe, expect, it } from "vitest";
import { getAdminBreadcrumb } from "@/components/admin/AdminPrimitives";
import {
  getCollapsedAdminNavLinks,
  getVisibleAdminNav,
} from "@/components/admin/AdminSidebar";

describe("getAdminBreadcrumb", () => {
  it("resolves known admin routes to crisp Vietnamese breadcrumb labels", () => {
    expect(getAdminBreadcrumb("/admin")).toEqual({
      section: "Quản trị",
      page: "Tổng quan kinh doanh",
    });
    expect(getAdminBreadcrumb("/admin/pos")).toEqual({
      section: "Quản trị",
      page: "Bán tại quầy (POS)",
    });
    expect(getAdminBreadcrumb("/admin/orders")).toEqual({
      section: "Quản trị",
      page: "Đơn bán hàng",
    });
    expect(getAdminBreadcrumb("/admin/inventory")).toEqual({
      section: "Nhập hàng & Kho",
      page: "Nhật ký tồn kho",
    });
    expect(getAdminBreadcrumb("/admin/staff")).toEqual({
      section: "Danh mục & Đối tác",
      page: "Nhân viên",
    });
  });

  it("falls back safely for unknown nested admin routes", () => {
    expect(getAdminBreadcrumb("/admin/unknown")).toEqual({
      section: "Quản trị",
      page: "Không gian làm việc",
    });
  });
});

describe("getCollapsedAdminNavLinks RBAC flattening", () => {
  it("flattens all child routes for Admin so collapsed sidebar keeps 1-click navigation", () => {
    const links = getCollapsedAdminNavLinks("Admin");
    const hrefs = links.map((l) => l.href);

    expect(hrefs).toContain("/admin");
    expect(hrefs).toContain("/admin/pos");
    expect(hrefs).toContain("/admin/orders");
    expect(hrefs).toContain("/admin/products");
    expect(hrefs).toContain("/admin/purchases");
    expect(hrefs).toContain("/admin/inventory");
    expect(hrefs).toContain("/admin/vouchers");
    expect(hrefs).toContain("/admin/catalog");
    expect(hrefs).toContain("/admin/customers");
    expect(hrefs).toContain("/admin/staff");
    expect(hrefs).toContain("/admin/reports");
  });

  it("restricts Cashier to permitted links only", () => {
    const links = getCollapsedAdminNavLinks("Cashier");
    const hrefs = links.map((l) => l.href);

    expect(hrefs).toContain("/admin");
    expect(hrefs).toContain("/admin/pos");
    expect(hrefs).toContain("/admin/orders");
    expect(hrefs).toContain("/admin/products");
    expect(hrefs).toContain("/admin/customers");
    expect(hrefs).not.toContain("/admin/reports");
    expect(hrefs).not.toContain("/admin/staff");
    expect(hrefs).not.toContain("/admin/vouchers");
    expect(hrefs).not.toContain("/admin/purchases");
    expect(hrefs).not.toContain("/admin/inventory");
  });

  it("restricts Warehouse to inventory, purchases, products and catalog", () => {
    const visible = getVisibleAdminNav("Warehouse");
    expect(visible.length).toBeGreaterThan(0);

    const links = getCollapsedAdminNavLinks("Warehouse");
    const hrefs = links.map((l) => l.href);

    expect(hrefs).toContain("/admin/products");
    expect(hrefs).toContain("/admin/purchases");
    expect(hrefs).toContain("/admin/inventory");
    expect(hrefs).toContain("/admin/catalog");
    expect(hrefs).not.toContain("/admin");
    expect(hrefs).not.toContain("/admin/pos");
    expect(hrefs).not.toContain("/admin/reports");
    expect(hrefs).not.toContain("/admin/staff");
  });
});
