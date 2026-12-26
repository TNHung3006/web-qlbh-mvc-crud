"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  BrandDto,
  CategoryDto,
  CountryDto,
  ProductGroupDto,
  SupplierDto,
  UnitDto,
} from "@/types/api";

export default function AdminCatalogPage() {
  const queryClient = useQueryClient();

  const { data: groups = [] } = useQuery({
    queryKey: ["catalog", "groups"],
    queryFn: () => apiClient.get<ProductGroupDto[]>("/api/v1/catalog/groups"),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ["catalog", "categories"],
    queryFn: () => apiClient.get<CategoryDto[]>("/api/v1/catalog/categories"),
  });
  const { data: brands = [] } = useQuery({
    queryKey: ["catalog", "brands"],
    queryFn: () => apiClient.get<BrandDto[]>("/api/v1/catalog/brands"),
  });
  const { data: countries = [] } = useQuery({
    queryKey: ["catalog", "countries"],
    queryFn: () => apiClient.get<CountryDto[]>("/api/v1/catalog/countries"),
    staleTime: 10 * 60_000,
  });
  const { data: units = [] } = useQuery({
    queryKey: ["catalog", "units"],
    queryFn: () => apiClient.get<UnitDto[]>("/api/v1/catalog/units"),
  });
  const { data: suppliers = [] } = useQuery({
    queryKey: ["catalog", "suppliers"],
    queryFn: () => apiClient.get<SupplierDto[]>("/api/v1/catalog/suppliers"),
  });

  // Inline quick-create states per tab
  const [groupName, setGroupName] = React.useState("");
  const [groupOrder, setGroupOrder] = React.useState(0);

  const [catName, setCatName] = React.useState("");
  const [catGroupId, setCatGroupId] = React.useState(0);

  const [brandName, setBrandName] = React.useState("");
  const [brandCountry, setBrandCountry] = React.useState("VN");

  const [unitName, setUnitName] = React.useState("");

  const [supName, setSupName] = React.useState("");
  const [supPhone, setSupPhone] = React.useState("");
  const [supEmail, setSupEmail] = React.useState("");
  const [supAddress, setSupAddress] = React.useState("");

  const [busy, setBusy] = React.useState<string | null>(null);

  const invalidate = async (key: string) => {
    await queryClient.invalidateQueries({ queryKey: ["catalog", key] });
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setBusy("group");
    try {
      await apiClient.post("/api/v1/catalog/groups", {
        name: groupName.trim(),
        displayOrder: Number(groupOrder || 0),
      });
      setGroupName("");
      toast.success("Đã thêm nhóm sản phẩm.");
      await invalidate("groups");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Lỗi tạo nhóm SP.");
    } finally {
      setBusy(null);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const gid = catGroupId || groups[0]?.id || 0;
    if (!catName.trim() || !gid) {
      toast.error("Nhập tên loại và chọn nhóm sản phẩm.");
      return;
    }
    setBusy("category");
    try {
      await apiClient.post("/api/v1/catalog/categories", {
        name: catName.trim(),
        productGroupId: gid,
      });
      setCatName("");
      toast.success("Đã thêm loại sản phẩm.");
      await invalidate("categories");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Lỗi tạo loại SP.");
    } finally {
      setBusy(null);
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    setBusy("brand");
    try {
      await apiClient.post("/api/v1/catalog/brands", {
        name: brandName.trim(),
        countryCode: brandCountry || countries[0]?.code || "VN",
      });
      setBrandName("");
      toast.success("Đã thêm thương hiệu.");
      await invalidate("brands");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Lỗi tạo thương hiệu.");
    } finally {
      setBusy(null);
    }
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitName.trim()) return;
    setBusy("unit");
    try {
      await apiClient.post("/api/v1/catalog/units", {
        name: unitName.trim(),
      });
      setUnitName("");
      toast.success("Đã thêm đơn vị tính.");
      await invalidate("units");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Lỗi tạo ĐVT.");
    } finally {
      setBusy(null);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim() || !supPhone.trim()) {
      toast.error("Vui lòng nhập tên và SĐT nhà cung cấp.");
      return;
    }
    setBusy("supplier");
    try {
      await apiClient.post("/api/v1/catalog/suppliers", {
        name: supName.trim(),
        phone: supPhone.trim(),
        email: supEmail.trim() || null,
        address: supAddress.trim() || null,
      });
      setSupName("");
      setSupPhone("");
      setSupEmail("");
      setSupAddress("");
      toast.success("Đã thêm nhà cung cấp.");
      await invalidate("suppliers");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Lỗi tạo NCC.");
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (
    endpoint: string,
    key: string,
    label: string
  ) => {
    if (!window.confirm(`Bạn có chắc muốn xóa "${label}"?`)) return;
    try {
      await apiClient.delete(endpoint);
      toast.success(`Đã xóa ${label}.`);
      await invalidate(key);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Không thể xóa.");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Danh mục & Nhà cung cấp
        </h1>
        <p className="text-sm text-muted-foreground">
          Gom gọn 5 danh mục nền (Nhóm SP, Loại SP, Hãng SX, Đơn vị tính, Nhà cung cấp) vào một trang duy nhất.
        </p>
      </div>

      <Tabs defaultValue="groups" className="space-y-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="groups">Nhóm SP ({groups.length})</TabsTrigger>
          <TabsTrigger value="categories">
            Loại SP ({categories.length})
          </TabsTrigger>
          <TabsTrigger value="brands">Hãng SX ({brands.length})</TabsTrigger>
          <TabsTrigger value="units">Đơn vị tính ({units.length})</TabsTrigger>
          <TabsTrigger value="suppliers">
            Nhà cung cấp ({suppliers.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Groups */}
        <TabsContent value="groups" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Thêm nhóm sản phẩm</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateGroup}
                className="flex flex-wrap items-end gap-3"
              >
                <div className="min-w-56 flex-1 space-y-1">
                  <Label htmlFor="groupName">Tên nhóm *</Label>
                  <Input
                    id="groupName"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="VD: Nước uống năng lượng"
                  />
                </div>
                <div className="w-28 space-y-1">
                  <Label htmlFor="groupOrder">Thứ tự</Label>
                  <Input
                    id="groupOrder"
                    type="number"
                    value={groupOrder}
                    onChange={(e) => setGroupOrder(Number(e.target.value))}
                  />
                </div>
                <Button type="submit" disabled={busy === "group"}>
                  {busy === "group" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Thêm nhóm
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tên nhóm</TableHead>
                    <TableHead>Slug</TableHead>
                    <TableHead className="text-right">Thứ tự</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groups.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell className="font-semibold">{g.name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {g.slug}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {g.displayOrder}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-rose-600"
                          onClick={() =>
                            handleDelete(
                              `/api/v1/catalog/groups/${g.id}`,
                              "groups",
                              g.name
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Categories */}
        <TabsContent value="categories" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Thêm loại sản phẩm</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateCategory}
                className="flex flex-wrap items-end gap-3"
              >
                <div className="min-w-56 flex-1 space-y-1">
                  <Label htmlFor="catName">Tên loại *</Label>
                  <Input
                    id="catName"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="VD: Trà xanh không độ"
                  />
                </div>
                <div className="min-w-52 space-y-1">
                  <Label htmlFor="catGroup">Thuộc nhóm *</Label>
                  <select
                    id="catGroup"
                    className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                    value={catGroupId || groups[0]?.id || 0}
                    onChange={(e) => setCatGroupId(Number(e.target.value))}
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="submit" disabled={busy === "category"}>
                  <Plus className="h-4 w-4" />
                  Thêm loại
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tên loại sản phẩm</TableHead>
                    <TableHead>Nhóm sản phẩm</TableHead>
                    <TableHead>Slug</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-semibold">{c.name}</TableCell>
                      <TableCell>{c.productGroupName}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {c.slug}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-rose-600"
                          onClick={() =>
                            handleDelete(
                              `/api/v1/catalog/categories/${c.id}`,
                              "categories",
                              c.name
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Brands */}
        <TabsContent value="brands" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Thêm thương hiệu / Hãng SX</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateBrand}
                className="flex flex-wrap items-end gap-3"
              >
                <div className="min-w-56 flex-1 space-y-1">
                  <Label htmlFor="brandName">Tên thương hiệu *</Label>
                  <Input
                    id="brandName"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="VD: Suntory PepsiCo"
                  />
                </div>
                <div className="min-w-44 space-y-1">
                  <Label htmlFor="brandCountry">Xuất xứ *</Label>
                  <select
                    id="brandCountry"
                    className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                    value={brandCountry}
                    onChange={(e) => setBrandCountry(e.target.value)}
                  >
                    {countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="submit" disabled={busy === "brand"}>
                  <Plus className="h-4 w-4" />
                  Thêm hãng
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Thương hiệu</TableHead>
                    <TableHead>Xuất xứ</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {brands.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-semibold">{b.name}</TableCell>
                      <TableCell>
                        {b.countryName} ({b.countryCode})
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-rose-600"
                          onClick={() =>
                            handleDelete(
                              `/api/v1/catalog/brands/${b.id}`,
                              "brands",
                              b.name
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: Units */}
        <TabsContent value="units" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Thêm đơn vị tính</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateUnit}
                className="flex flex-wrap items-end gap-3"
              >
                <div className="min-w-56 flex-1 space-y-1">
                  <Label htmlFor="unitName">Tên đơn vị tính *</Label>
                  <Input
                    id="unitName"
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    placeholder="VD: Lon, Chai, Lốc 6 lon, Thùng 24..."
                  />
                </div>
                <Button type="submit" disabled={busy === "unit"}>
                  <Plus className="h-4 w-4" />
                  Thêm ĐVT
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Đơn vị tính</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {units.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        #{u.id}
                      </TableCell>
                      <TableCell className="font-semibold">{u.name}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-rose-600"
                          onClick={() =>
                            handleDelete(
                              `/api/v1/catalog/units/${u.id}`,
                              "units",
                              u.name
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 5: Suppliers */}
        <TabsContent value="suppliers" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Thêm nhà cung cấp</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateSupplier}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
              >
                <Input
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Tên NCC *"
                />
                <Input
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="Số điện thoại *"
                />
                <Input
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="Email"
                />
                <Input
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  placeholder="Địa chỉ"
                />
                <Button type="submit" disabled={busy === "supplier"}>
                  <Plus className="h-4 w-4" />
                  Thêm NCC
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nhà cung cấp</TableHead>
                    <TableHead>Liên hệ</TableHead>
                    <TableHead>Địa chỉ</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-semibold">{s.name}</TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium">{s.phone}</p>
                        {s.email && (
                          <p className="text-muted-foreground">{s.email}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {[s.address, s.wardName, s.provinceName]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-rose-600"
                          onClick={() =>
                            handleDelete(
                              `/api/v1/catalog/suppliers/${s.id}`,
                              "suppliers",
                              s.name
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
