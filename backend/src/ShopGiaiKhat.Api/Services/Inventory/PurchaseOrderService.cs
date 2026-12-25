using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Inventory;

namespace ShopGiaiKhat.Api.Services.Inventory;

public sealed class PurchaseOrderService : IPurchaseOrderService
{
    private const string OrderCodeAlphabet = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private readonly AppDbContext _db;

    public PurchaseOrderService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<PagedResult<PurchaseOrderDto>> GetPurchaseOrdersAsync(
        PurchaseOrderQueryParams query,
        CancellationToken ct = default)
    {
        var page = Math.Max(1, query.Page);
        var pageSize = Math.Clamp(query.PageSize, 1, 100);

        var q = _db.PurchaseOrders
            .AsNoTracking()
            .Include(p => p.Supplier)
            .Include(p => p.Staff)
            .Include(p => p.Items)
                .ThenInclude(i => i.Product)
                    .ThenInclude(pr => pr.Unit)
            .AsQueryable();

        if (query.Status.HasValue)
        {
            q = q.Where(p => p.Status == query.Status.Value);
        }

        if (query.SupplierId.HasValue)
        {
            q = q.Where(p => p.SupplierId == query.SupplierId.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            q = q.Where(p =>
                p.OrderCode.Contains(term) ||
                p.Supplier.Name.Contains(term) ||
                (p.Note != null && p.Note.Contains(term)));
        }

        var totalCount = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(p => p.CreatedAt)
            .ThenByDescending(p => p.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var dtos = items.Select(MapPurchaseOrder).ToList();
        return new PagedResult<PurchaseOrderDto>(dtos, totalCount, page, pageSize);
    }

    public async Task<PurchaseOrderDto> GetPurchaseOrderByIdAsync(int id, CancellationToken ct = default)
    {
        var po = await _db.PurchaseOrders
            .AsNoTracking()
            .Include(p => p.Supplier)
            .Include(p => p.Staff)
            .Include(p => p.Items)
                .ThenInclude(i => i.Product)
                    .ThenInclude(pr => pr.Unit)
            .FirstOrDefaultAsync(p => p.Id == id, ct);

        if (po is null)
        {
            throw new NotFoundException($"Không tìm thấy phiếu nhập #{id}.");
        }

        return MapPurchaseOrder(po);
    }

    public async Task<PurchaseOrderDto> CreatePurchaseOrderAsync(
        int staffId,
        CreatePurchaseOrderRequest request,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (request.SupplierId <= 0)
        {
            throw new BusinessRuleException("Nhà cung cấp không hợp lệ.");
        }

        var status = request.Status ?? PurchaseOrderStatus.Ordered;
        if (status is not (PurchaseOrderStatus.Draft or PurchaseOrderStatus.Ordered))
        {
            throw new BusinessRuleException("Trạng thái tạo phiếu nhập chỉ chấp nhận Draft hoặc Ordered.");
        }

        var note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        if (note is { Length: > 500 })
        {
            throw new BusinessRuleException("Ghi chú phiếu nhập tối đa 500 ký tự.");
        }

        if (request.Items is null || request.Items.Count == 0)
        {
            throw new BusinessRuleException("Phiếu nhập phải có ít nhất 1 sản phẩm.");
        }

        foreach (var item in request.Items)
        {
            if (item.ProductId <= 0)
            {
                throw new BusinessRuleException("Mã sản phẩm không hợp lệ.");
            }
            if (item.Quantity <= 0)
            {
                throw new BusinessRuleException("Số lượng nhập phải lớn hơn 0.");
            }
            if (item.ImportUnitPrice < 0)
            {
                throw new BusinessRuleException("Đơn giá nhập không được âm.");
            }
        }

        var supplierExists = await _db.Suppliers
            .AsNoTracking()
            .AnyAsync(s => s.Id == request.SupplierId, ct);
        if (!supplierExists)
        {
            throw new NotFoundException($"Nhà cung cấp #{request.SupplierId} không tồn tại hoặc đã bị xóa.");
        }

        // Merge duplicate ProductId lines only if rounded ImportUnitPrice matches; otherwise reject clearly.
        var mergedLines = new List<(int ProductId, int Quantity, decimal ImportUnitPrice)>();
        foreach (var group in request.Items.GroupBy(i => i.ProductId).OrderBy(g => g.Key))
        {
            var roundedPrices = group
                .Select(x => decimal.Round(x.ImportUnitPrice, 0, MidpointRounding.AwayFromZero))
                .Distinct()
                .ToList();

            if (roundedPrices.Count > 1)
            {
                throw new BusinessRuleException(
                    $"Sản phẩm #{group.Key} bị trùng lặp dòng với đơn giá nhập khác nhau. Vui lòng gộp hoặc điều chỉnh.");
            }

            long totalQty = 0;
            foreach (var line in group)
            {
                totalQty += line.Quantity;
                if (totalQty > int.MaxValue)
                {
                    throw new BusinessRuleException($"Tổng số lượng nhập cho sản phẩm #{group.Key} vượt quá giới hạn.");
                }
            }

            mergedLines.Add((group.Key, (int)totalQty, roundedPrices[0]));
        }

        var productIds = mergedLines.Select(l => l.ProductId).ToList();
        var products = await _db.Products
            .AsNoTracking()
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, ct);

        if (products.Count != productIds.Count)
        {
            var missingId = productIds.First(id => !products.ContainsKey(id));
            throw new NotFoundException($"Sản phẩm #{missingId} không tồn tại hoặc đã bị xóa.");
        }

        foreach (var line in mergedLines)
        {
            var product = products[line.ProductId];
            if (product.Status == ProductStatus.Inactive)
            {
                throw new BusinessRuleException($"Sản phẩm '{product.Name}' đang ngừng kinh doanh, không thể tạo phiếu nhập.");
            }
        }

        var now = DateTime.UtcNow;
        var orderCode = await GenerateUniqueOrderCodeAsync(now, ct);

        var poItems = new List<PurchaseOrderItem>(mergedLines.Count);
        decimal totalAmount = 0m;
        foreach (var line in mergedLines)
        {
            var lineTotal = line.Quantity * line.ImportUnitPrice;
            totalAmount += lineTotal;
            poItems.Add(new PurchaseOrderItem
            {
                ProductId = line.ProductId,
                Quantity = line.Quantity,
                ImportUnitPrice = line.ImportUnitPrice,
                LineTotal = lineTotal
            });
        }

        var po = new PurchaseOrder
        {
            OrderCode = orderCode,
            SupplierId = request.SupplierId,
            StaffId = staffId,
            Status = status,
            TotalAmount = totalAmount,
            Note = note,
            CreatedAt = now,
            UpdatedAt = now,
            Items = poItems
        };

        _db.PurchaseOrders.Add(po);
        await _db.SaveChangesAsync(ct);

        return await GetPurchaseOrderByIdAsync(po.Id, ct);
    }

    public async Task<PurchaseOrderDto> ReceivePurchaseOrderAsync(
        int id,
        int staffId,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        // First write statement atomically claims the transition (prevents double-receive races).
        var claimed = await _db.PurchaseOrders
            .Where(p => p.Id == id &&
                        (p.Status == PurchaseOrderStatus.Draft || p.Status == PurchaseOrderStatus.Ordered))
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(p => p.Status, PurchaseOrderStatus.Received)
                    .SetProperty(p => p.ReceivedAt, now)
                    .SetProperty(p => p.UpdatedAt, now),
                ct);

        if (claimed == 0)
        {
            await tx.RollbackAsync(ct);
            var existingStatus = await _db.PurchaseOrders
                .AsNoTracking()
                .Where(p => p.Id == id)
                .Select(p => (PurchaseOrderStatus?)p.Status)
                .FirstOrDefaultAsync(ct);

            if (!existingStatus.HasValue)
            {
                throw new NotFoundException($"Không tìm thấy phiếu nhập #{id}.");
            }

            throw new ConflictException(
                $"Phiếu nhập #{id} đang ở trạng thái '{existingStatus.Value}', không thể nhận kho.");
        }

        var poOrderCode = await _db.PurchaseOrders
            .AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => p.OrderCode)
            .FirstAsync(ct);

        var items = await _db.PurchaseOrderItems
            .AsNoTracking()
            .Where(i => i.PurchaseOrderId == id)
            .OrderBy(i => i.ProductId)
            .ToListAsync(ct);

        if (items.Count == 0)
        {
            await tx.RollbackAsync(ct);
            throw new BusinessRuleException("Phiếu nhập không có sản phẩm để nhận kho.");
        }

        foreach (var item in items)
        {
            var updated = false;
            var stockBefore = 0;
            var stockAfter = 0;

            for (var attempt = 0; attempt < 3; attempt++)
            {
                var product = await _db.Products
                    .IgnoreQueryFilters()
                    .AsNoTracking()
                    .Where(p => p.Id == item.ProductId && !p.IsDeleted)
                    .Select(p => new
                    {
                        p.Id,
                        p.StockQuantity,
                        p.CostPrice,
                        p.Status
                    })
                    .FirstOrDefaultAsync(ct);

                if (product is null)
                {
                    await tx.RollbackAsync(ct);
                    throw new ConflictException($"Sản phẩm #{item.ProductId} không tồn tại hoặc đã bị xóa.");
                }

                var oldStock = product.StockQuantity;
                var oldCost = product.CostPrice;
                var newStockLong = (long)oldStock + item.Quantity;
                if (newStockLong > int.MaxValue)
                {
                    await tx.RollbackAsync(ct);
                    throw new BusinessRuleException($"Tồn kho sản phẩm #{item.ProductId} vượt quá giới hạn.");
                }

                var newStock = (int)newStockLong;
                var newCost = newStock > 0
                    ? Math.Round(
                        ((oldStock * oldCost) + (item.Quantity * item.ImportUnitPrice)) / newStock,
                        0,
                        MidpointRounding.AwayFromZero)
                    : item.ImportUnitPrice;

                int affected;
                if (product.Status == ProductStatus.OutOfStock && newStock > 0)
                {
                    affected = await _db.Products
                        .IgnoreQueryFilters()
                        .Where(p => p.Id == item.ProductId &&
                                    !p.IsDeleted &&
                                    p.StockQuantity == oldStock &&
                                    p.CostPrice == oldCost)
                        .ExecuteUpdateAsync(
                            s => s
                                .SetProperty(p => p.StockQuantity, newStock)
                                .SetProperty(p => p.CostPrice, newCost)
                                .SetProperty(p => p.Status, ProductStatus.Active)
                                .SetProperty(p => p.UpdatedAt, now),
                            ct);
                }
                else
                {
                    affected = await _db.Products
                        .IgnoreQueryFilters()
                        .Where(p => p.Id == item.ProductId &&
                                    !p.IsDeleted &&
                                    p.StockQuantity == oldStock &&
                                    p.CostPrice == oldCost)
                        .ExecuteUpdateAsync(
                            s => s
                                .SetProperty(p => p.StockQuantity, newStock)
                                .SetProperty(p => p.CostPrice, newCost)
                                .SetProperty(p => p.UpdatedAt, now),
                            ct);
                }

                if (affected == 1)
                {
                    stockBefore = oldStock;
                    stockAfter = newStock;
                    updated = true;
                    break;
                }
            }

            if (!updated)
            {
                await tx.RollbackAsync(ct);
                throw new ConflictException($"Xung đột cập nhật tồn kho cho sản phẩm #{item.ProductId}. Vui lòng thử lại.");
            }

            _db.InventoryTransactions.Add(new InventoryTransaction
            {
                ProductId = item.ProductId,
                ChangeQuantity = item.Quantity,
                StockBefore = stockBefore,
                StockAfter = stockAfter,
                Reason = InventoryReason.PurchaseImport,
                ReferenceCode = poOrderCode,
                CreatedByUserId = staffId,
                Note = $"Nhập kho từ phiếu {poOrderCode}",
                CreatedAt = now
            });
        }

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        _db.ChangeTracker.Clear();

        return await GetPurchaseOrderByIdAsync(id, ct);
    }

    public async Task<PurchaseOrderDto> CancelPurchaseOrderAsync(int id, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;

        var claimed = await _db.PurchaseOrders
            .Where(p => p.Id == id &&
                        (p.Status == PurchaseOrderStatus.Draft || p.Status == PurchaseOrderStatus.Ordered))
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(p => p.Status, PurchaseOrderStatus.Cancelled)
                    .SetProperty(p => p.UpdatedAt, now),
                ct);

        if (claimed == 0)
        {
            var existingStatus = await _db.PurchaseOrders
                .AsNoTracking()
                .Where(p => p.Id == id)
                .Select(p => (PurchaseOrderStatus?)p.Status)
                .FirstOrDefaultAsync(ct);

            if (!existingStatus.HasValue)
            {
                throw new NotFoundException($"Không tìm thấy phiếu nhập #{id}.");
            }

            throw new ConflictException(
                $"Phiếu nhập #{id} đang ở trạng thái '{existingStatus.Value}', không thể hủy.");
        }

        _db.ChangeTracker.Clear();
        return await GetPurchaseOrderByIdAsync(id, ct);
    }

    public async Task<PagedResult<InventoryTransactionDto>> GetInventoryTransactionsAsync(
        InventoryTransactionQueryParams query,
        CancellationToken ct = default)
    {
        var page = Math.Max(1, query.Page);
        var pageSize = Math.Clamp(query.PageSize, 1, 100);

        var q = _db.InventoryTransactions
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Include(t => t.Product)
            .Include(t => t.CreatedByUser)
            .AsQueryable();

        if (query.ProductId.HasValue)
        {
            q = q.Where(t => t.ProductId == query.ProductId.Value);
        }

        if (query.Reason.HasValue)
        {
            q = q.Where(t => t.Reason == query.Reason.Value);
        }

        if (query.From.HasValue)
        {
            var fromUtc = NormalizeUtcStart(query.From.Value);
            q = q.Where(t => t.CreatedAt >= fromUtc);
        }

        if (query.To.HasValue)
        {
            var toUtc = NormalizeUtcEnd(query.To.Value);
            q = q.Where(t => t.CreatedAt <= toUtc);
        }

        var totalCount = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(t => t.CreatedAt)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new InventoryTransactionDto(
                t.Id,
                t.ProductId,
                t.Product.Sku,
                t.Product.Name,
                t.ChangeQuantity,
                t.StockBefore,
                t.StockAfter,
                t.Reason,
                t.ReferenceCode,
                t.CreatedByUserId,
                t.CreatedByUser != null ? t.CreatedByUser.FullName : null,
                t.Note,
                t.CreatedAt))
            .ToListAsync(ct);

        return new PagedResult<InventoryTransactionDto>(items, totalCount, page, pageSize);
    }

    public async Task<IReadOnlyList<LowStockProductDto>> GetLowStockProductsAsync(CancellationToken ct = default)
    {
        return await _db.Products
            .AsNoTracking()
            .Include(p => p.Unit)
            .Where(p =>
                (p.Status == ProductStatus.Active || p.Status == ProductStatus.OutOfStock) &&
                p.StockQuantity <= p.LowStockThreshold)
            .OrderBy(p => p.StockQuantity)
            .ThenBy(p => p.Name)
            .Select(p => new LowStockProductDto(
                p.Id,
                p.Sku,
                p.Name,
                p.Unit.Name,
                p.StockQuantity,
                p.LowStockThreshold,
                p.Status))
            .ToListAsync(ct);
    }

    public async Task<InventoryTransactionDto> AdjustInventoryAsync(
        int staffId,
        AdjustInventoryRequest request,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (request.ProductId <= 0)
        {
            throw new BusinessRuleException("Mã sản phẩm không hợp lệ.");
        }

        if (request.DeltaQuantity == 0)
        {
            throw new BusinessRuleException("Số lượng điều chỉnh phải khác 0.");
        }

        var note = request.Note?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(note))
        {
            throw new BusinessRuleException("Vui lòng nhập lý do điều chỉnh tồn kho.");
        }

        if (note.Length > 255)
        {
            throw new BusinessRuleException("Lý do điều chỉnh tối đa 255 ký tự.");
        }

        var now = DateTime.UtcNow;
        var delta = request.DeltaQuantity;
        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        var affected = await _db.Database.ExecuteSqlInterpolatedAsync(
            $"""
            UPDATE Products
            SET StockQuantity = StockQuantity + {delta}, UpdatedAt = {now}
            WHERE Id = {request.ProductId} AND IsDeleted = 0 AND StockQuantity + {delta} >= 0
            """,
            ct);

        if (affected == 0)
        {
            await tx.RollbackAsync(ct);
            var exists = await _db.Products
                .AsNoTracking()
                .AnyAsync(p => p.Id == request.ProductId, ct);

            if (!exists)
            {
                throw new NotFoundException($"Không tìm thấy sản phẩm #{request.ProductId}.");
            }

            throw new ConflictException("Tồn kho không đủ để thực hiện điều chỉnh âm.");
        }

        var product = await _db.Products
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(p => p.Id == request.ProductId)
            .Select(p => new { p.Id, p.Sku, p.Name, p.StockQuantity })
            .FirstAsync(ct);

        var stockAfter = product.StockQuantity;
        var stockBefore = stockAfter - delta;

        var entry = new InventoryTransaction
        {
            ProductId = product.Id,
            ChangeQuantity = delta,
            StockBefore = stockBefore,
            StockAfter = stockAfter,
            Reason = InventoryReason.ManualAdjustment,
            CreatedByUserId = staffId,
            Note = note,
            CreatedAt = now
        };

        _db.InventoryTransactions.Add(entry);
        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var staffName = await _db.Users
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(u => u.Id == staffId)
            .Select(u => u.FullName)
            .FirstOrDefaultAsync(ct);

        return new InventoryTransactionDto(
            entry.Id,
            product.Id,
            product.Sku,
            product.Name,
            entry.ChangeQuantity,
            entry.StockBefore,
            entry.StockAfter,
            entry.Reason,
            entry.ReferenceCode,
            entry.CreatedByUserId,
            staffName,
            entry.Note,
            entry.CreatedAt);
    }

    private async Task<string> GenerateUniqueOrderCodeAsync(DateTime nowUtc, CancellationToken ct)
    {
        var datePart = nowUtc.AddHours(7).ToString("yyyyMMdd");
        for (var attempt = 0; attempt < 10; attempt++)
        {
            var candidate = $"PN{datePart}-{GenerateRandomCode(6)}";
            var exists = await _db.PurchaseOrders
                .AsNoTracking()
                .AnyAsync(p => p.OrderCode == candidate, ct);
            if (!exists)
            {
                return candidate;
            }
        }

        throw new ConflictException("Không thể sinh mã phiếu nhập duy nhất. Vui lòng thử lại.");
    }

    private static string GenerateRandomCode(int length)
    {
        return string.Create(length, OrderCodeAlphabet, static (span, alphabet) =>
        {
            for (var i = 0; i < span.Length; i++)
            {
                span[i] = alphabet[RandomNumberGenerator.GetInt32(alphabet.Length)];
            }
        });
    }

    private static PurchaseOrderDto MapPurchaseOrder(PurchaseOrder po) =>
        new(
            po.Id,
            po.OrderCode,
            po.SupplierId,
            po.Supplier?.Name ?? string.Empty,
            po.StaffId,
            po.Staff?.FullName ?? string.Empty,
            po.Status,
            po.TotalAmount,
            po.Note,
            po.ReceivedAt,
            po.CreatedAt,
            po.UpdatedAt,
            po.Items
                .OrderBy(i => i.ProductId)
                .Select(i => new PurchaseOrderItemDto(
                    i.Id,
                    i.ProductId,
                    i.Product?.Sku ?? string.Empty,
                    i.Product?.Name ?? string.Empty,
                    i.Product?.Unit?.Name ?? string.Empty,
                    i.Quantity,
                    i.ImportUnitPrice,
                    i.LineTotal))
                .ToList());

    private static DateTime NormalizeUtcStart(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };

    private static DateTime NormalizeUtcEnd(DateTime value)
    {
        var normalized = NormalizeUtcStart(value);
        return normalized.TimeOfDay == TimeSpan.Zero
            ? normalized.Date.AddDays(1).AddTicks(-1)
            : normalized;
    }
}
