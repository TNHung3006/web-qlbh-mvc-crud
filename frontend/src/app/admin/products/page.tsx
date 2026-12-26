"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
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
  PagedResult,
  ProductAdminDto,
  ProductDto,
  ProductImageUploadResponse,
  ProductStatus,
  UnitDto,
} from "@/types/api";

interface ProductFormState {
  id?: number;
  sku: string;
  name: string;
  description: string;
  unitPrice: number;
  salePrice: string;
  costPrice: number;
  stockQuantity: number;
  lowStockThreshold: number;
  status: ProductStatus;
  categoryId: number;
  brandId: number;
  unitId: number;
  imageUrl: string;
}

const EMPTY_FORM: ProductFormState = {
  sku: "",
  name: "",
  description: "",
  unitPrice: 10_000,
  salePrice: "",
  costPrice: 7_000,
  stockQuantity: 0,
  lowStockThreshold: 10,
  status: "Active",
  categoryId: 0,
  brandId: 0,
  unitId: 0,
  imageUrl: "",
};

export default function AdminProductsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canEdit = user?.role === "Admin" || user?.role === "Warehouse";

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("");
  const [page, setPage] = React.useState(1);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [form, setForm] = React.useState<ProductFormState>(EMPTY_FORM);
  const [imageFile, setImageFile] = React.useState<File | null>(null);
  const [imagePreview, setImagePreview] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  React.useEffect(() => {
    return () => {
      if (imagePreview?.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  const { data: categories = [] } = useQuery({
    queryKey: ["catalog", "categories"],
    queryFn: () => apiClient.get<CategoryDto[]>("/api/v1/catalog/categories"),
    staleTime: 5 * 60_000,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ["catalog", "brands"],
    queryFn: () => apiClient.get<BrandDto[]>("/api/v1/catalog/brands"),
    staleTime: 5 * 60_000,
  });

  const { data: units = [] } = useQuery({
    queryKey: ["catalog", "units"],
    queryFn: () => apiClient.get<UnitDto[]>("/api/v1/catalog/units"),
    staleTime: 5 * 60_000,
  });

  const productsEndpoint = canEdit ? "/api/v1/admin/products" : "/api/v1/products";

  const { data, isLoading } = useQuery({
    queryKey: [
      "admin",
      "products",
      productsEndpoint,
      debouncedSearch,
      categoryFilter,
      page,
    ],
    queryFn: () =>
      apiClient.get<PagedResult<ProductDto | ProductAdminDto>>(
        `${productsEndpoint}${buildQueryString({
          search: debouncedSearch || undefined,
          categoryId: categoryFilter ? Number(categoryFilter) : undefined,
          page,
          pageSize: 15,
        })}`
      ),
    enabled: Boolean(user),
  });

  const products = data?.items ?? [];
  const totalPages = data?.totalPages ?? 1;

  const openCreateDialog = () => {
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id ?? 0,
      brandId: brands[0]?.id ?? 0,
      unitId: units[0]?.id ?? 0,
    });
    setImageFile(null);
    setImagePreview(null);
    setDialogOpen(true);
  };

  const openEditDialog = (product: ProductAdminDto) => {
    setForm({
      id: product.id,
      sku: product.sku,
      name: product.name,
      description: product.description ?? "",
      unitPrice: product.unitPrice,
      salePrice: product.salePrice != null ? String(product.salePrice) : "",
      costPrice: product.costPrice,
      stockQuantity: product.stockQuantity,
      lowStockThreshold: product.lowStockThreshold,
      status: product.status,
      categoryId: product.categoryId,
      brandId: product.brandId,
      unitId: product.unitId,
      imageUrl: product.imageUrl ?? "",
    });
    setImageFile(null);
    setImagePreview(product.imageUrl ?? null);
    setDialogOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (imagePreview?.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.sku.trim() || !form.name.trim()) {
      toast.error("Vui lòng nhập đầy đủ mã SKU và tên sản phẩm.");
      return;
    }
    if (!form.categoryId || !form.brandId || !form.unitId) {
      toast.error("Vui lòng chọn Loại sản phẩm, Thương hiệu và Đơn vị tính.");
      return;
    }

    const parsedSalePrice =
      form.salePrice.trim() === "" ? null : Number(form.salePrice);

    setSaving(true);
    try {
      let saved: ProductAdminDto;
      if (form.id) {
        saved = await apiClient.put<ProductAdminDto>(
          `/api/v1/products/${form.id}`,
          {
            sku: form.sku.trim(),
            name: form.name.trim(),
            description: form.description.trim() || null,
            unitPrice: Number(form.unitPrice),
            salePrice: parsedSalePrice,
            costPrice: Number(form.costPrice),
            lowStockThreshold: Number(form.lowStockThreshold),
            imageUrl: form.imageUrl.trim() || null,
            status: form.status,
            categoryId: Number(form.categoryId),
            brandId: Number(form.brandId),
            unitId: Number(form.unitId),
          }
        );
      } else {
        saved = await apiClient.post<ProductAdminDto>("/api/v1/products", {
          sku: form.sku.trim(),
          name: form.name.trim(),
          description: form.description.trim() || null,
          unitPrice: Number(form.unitPrice),
          salePrice: parsedSalePrice,
          costPrice: Number(form.costPrice),
          stockQuantity: Number(form.stockQuantity),
          lowStockThreshold: Number(form.lowStockThreshold),
          imageUrl: form.imageUrl.trim() || null,
          status: form.status,
          categoryId: Number(form.categoryId),
          brandId: Number(form.brandId),
          unitId: Number(form.unitId),
        });
      }

      if (imageFile) {
        const fd = new FormData();
        fd.append("file", imageFile);
        await apiClient.uploadFormData<ProductImageUploadResponse>(
          `/api/v1/products/${saved.id}/image`,
          fd
        );
      }

      toast.success(form.id ? "Đã cập nhật sản phẩm." : "Đã thêm sản phẩm mới.");
      setDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể lưu sản phẩm."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product: ProductDto) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa (ẩn mềm) sản phẩm "${product.name}"?`
      )
    ) {
      return;
    }

    try {
      await apiClient.delete(`/api/v1/products/${product.id}`);
      toast.success(`Đã xóa sản phẩm ${product.name}.`);
      await queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Không thể xóa sản phẩm."
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Quản lý sản phẩm
          </h1>
          <p className="text-sm text-muted-foreground">
            {canEdit
              ? "Quản lý danh mục SKU, giá bán, giá khuyến mãi, giá vốn và hình ảnh."
              : "Chế độ tra cứu nhanh sản phẩm & tồn kho dành cho Thu ngân."}
          </p>
        </div>
        {canEdit && (
          <Button type="button" className="rounded-xl" onClick={openCreateDialog}>
            <Plus className="h-4 w-4" />
            Thêm sản phẩm
          </Button>
        )}
      </div>

      {/* Filter Bar */}
      <Card className="rounded-2xl">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên sản phẩm hoặc mã SKU..."
              className="pl-9"
            />
          </div>
          <select
            aria-label="Lọc loại sản phẩm"
            className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả loại sản phẩm</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="rounded-2xl">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              Không tìm thấy sản phẩm nào.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead>Loại / Hãng</TableHead>
                    <TableHead className="text-right">Giá bán</TableHead>
                    {canEdit && (
                      <TableHead className="text-right">Giá vốn</TableHead>
                    )}
                    <TableHead className="text-right">Tồn kho</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    {canEdit && (
                      <TableHead className="text-right">Thao tác</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((p) => {
                    const adminP = canEdit ? (p as ProductAdminDto) : null;
                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1">
                              <img
                                src={p.imageUrl || "/uploads/products/banner.jpg"}
                                alt={p.name}
                                className="h-full w-full object-contain"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {p.name}
                              </p>
                              <p className="font-mono text-xs text-muted-foreground">
                                {p.sku} • {p.unitName}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-medium text-slate-800">
                            {p.categoryName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {p.brandName}
                          </p>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p.salePrice != null && p.salePrice < p.unitPrice ? (
                            <div>
                              <p className="font-bold text-primary-hover">
                                {formatVnd(p.salePrice)}
                              </p>
                              <p className="text-xs text-muted-foreground line-through">
                                {formatVnd(p.unitPrice)}
                              </p>
                            </div>
                          ) : (
                            <p className="font-semibold text-slate-900">
                              {formatVnd(p.unitPrice)}
                            </p>
                          )}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="text-right text-xs font-medium tabular-nums text-slate-600">
                            {adminP ? formatVnd(adminP.costPrice) : "—"}
                          </TableCell>
                        )}
                        <TableCell className="text-right">
                          <Badge
                            variant={
                              p.stockQuantity <= 0
                                ? "destructive"
                                : p.stockQuantity <=
                                    (adminP?.lowStockThreshold ?? 10)
                                  ? "warning"
                                  : "secondary"
                            }
                          >
                            {p.stockQuantity} {p.unitName}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              p.status === "Active"
                                ? "success"
                                : p.status === "OutOfStock"
                                  ? "destructive"
                                  : "secondary"
                            }
                          >
                            {p.status === "Active"
                              ? "Đang bán"
                              : p.status === "OutOfStock"
                                ? "Hết hàng"
                                : "Ngừng bán"}
                          </Badge>
                        </TableCell>
                        {canEdit && adminP && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => openEditDialog(adminP)}
                                aria-label="Sửa sản phẩm"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                onClick={() => handleDelete(p)}
                                aria-label="Xóa sản phẩm"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Tổng {data?.totalCount ?? 0} sản phẩm
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Trước
            </Button>
            <span className="text-xs font-medium">
              Trang {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Sau
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {form.id ? "Cập nhật sản phẩm" : "Thêm sản phẩm mới"}
            </DialogTitle>
            <DialogDescription>
              Điền thông tin sản phẩm. Hỗ trợ tải ảnh JPG/PNG/WebP tối đa 5MB.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Xem trước ảnh sản phẩm"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[11px] text-slate-400">
                    Chưa có ảnh
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="productImageUpload"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Chọn ảnh tải lên
                </Label>
                <input
                  id="productImageUpload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <p className="text-[11px] text-muted-foreground">
                  Kiểm tra magic bytes an toàn trên máy chủ (JPG, PNG, WebP).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="sku">Mã SKU *</Label>
                <Input
                  id="sku"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prodName">Tên sản phẩm *</Label>
                <Input
                  id="prodName"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="categoryId">Loại sản phẩm *</Label>
                <select
                  id="categoryId"
                  className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  value={form.categoryId}
                  onChange={(e) =>
                    setForm({ ...form, categoryId: Number(e.target.value) })
                  }
                >
                  <option value={0}>-- Chọn loại --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="brandId">Thương hiệu *</Label>
                <select
                  id="brandId"
                  className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  value={form.brandId}
                  onChange={(e) =>
                    setForm({ ...form, brandId: Number(e.target.value) })
                  }
                >
                  <option value={0}>-- Chọn hãng --</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="unitId">Đơn vị tính *</Label>
                <select
                  id="unitId"
                  className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  value={form.unitId}
                  onChange={(e) =>
                    setForm({ ...form, unitId: Number(e.target.value) })
                  }
                >
                  <option value={0}>-- Chọn ĐVT --</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="unitPrice">Giá niêm yết (đ) *</Label>
                <Input
                  id="unitPrice"
                  type="number"
                  min={0}
                  value={form.unitPrice}
                  onChange={(e) =>
                    setForm({ ...form, unitPrice: Number(e.target.value) })
                  }
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="salePrice">Giá khuyến mãi (đ)</Label>
                <Input
                  id="salePrice"
                  type="number"
                  min={0}
                  placeholder="Để trống nếu không giảm"
                  value={form.salePrice}
                  onChange={(e) =>
                    setForm({ ...form, salePrice: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="costPrice">Giá vốn (đ) *</Label>
                <Input
                  id="costPrice"
                  type="number"
                  min={0}
                  value={form.costPrice}
                  onChange={(e) =>
                    setForm({ ...form, costPrice: Number(e.target.value) })
                  }
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {!form.id && (
                <div className="space-y-1">
                  <Label htmlFor="stockQuantity">Tồn kho ban đầu</Label>
                  <Input
                    id="stockQuantity"
                    type="number"
                    min={0}
                    value={form.stockQuantity}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        stockQuantity: Number(e.target.value),
                      })
                    }
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="lowStockThreshold">Ngưỡng cảnh báo tồn</Label>
                <Input
                  id="lowStockThreshold"
                  type="number"
                  min={0}
                  value={form.lowStockThreshold}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      lowStockThreshold: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="status">Trạng thái</Label>
                <select
                  id="status"
                  className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value as ProductStatus,
                    })
                  }
                >
                  <option value="Active">Đang bán</option>
                  <option value="Inactive">Ngừng bán</option>
                  <option value="OutOfStock">Hết hàng</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="description">Mô tả sản phẩm</Label>
              <Textarea
                id="description"
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {form.id ? "Lưu thay đổi" : "Tạo sản phẩm"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
