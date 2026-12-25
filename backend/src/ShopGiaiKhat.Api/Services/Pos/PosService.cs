using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Orders;
using ShopGiaiKhat.Api.DTOs.Pos;
using ShopGiaiKhat.Api.Services.Vouchers;

namespace ShopGiaiKhat.Api.Services.Pos;

public sealed class PosService : IPosService
{
    private const string OrderCodeAlphabet = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";

    private readonly AppDbContext _db;
    private readonly IVoucherService _voucherService;

    public PosService(AppDbContext db, IVoucherService voucherService)
    {
        _db = db;
        _voucherService = voucherService;
    }

    public async Task<SalesOrderDto> CheckoutAsync(
        int staffId,
        PosCheckoutRequest req,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(req);

        if (req.Items is null || req.Items.Count == 0)
        {
            throw new BusinessRuleException("Đơn hàng POS phải có ít nhất 1 sản phẩm.");
        }

        if (req.Items.Any(i => i.ProductId <= 0 || i.Quantity <= 0))
        {
            throw new BusinessRuleException("Sản phẩm hoặc số lượng không hợp lệ.");
        }

        if (req.PaymentMethod is not (PaymentMethod.Cash or PaymentMethod.VietQR))
        {
            throw new BusinessRuleException("POS chỉ hỗ trợ thanh toán tiền mặt (Cash) hoặc VietQR.");
        }

        var note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim();
        if (note is { Length: > 500 })
        {
            throw new BusinessRuleException("Ghi chú đơn hàng tối đa 500 ký tự.");
        }

        string recipientName = "Khách lẻ";
        string recipientPhone = "0000000000";
        if (req.CustomerId.HasValue)
        {
            var customer = await _db.Users
                .AsNoTracking()
                .Where(u => u.Id == req.CustomerId.Value && u.IsActive)
                .Select(u => new { u.FullName, u.Phone })
                .FirstOrDefaultAsync(ct);

            if (customer is null)
            {
                throw new NotFoundException($"Không tìm thấy khách hàng #{req.CustomerId.Value}.");
            }

            recipientName = string.IsNullOrWhiteSpace(customer.FullName) ? "Khách hàng" : customer.FullName;
            recipientPhone = string.IsNullOrWhiteSpace(customer.Phone) ? "0000000000" : customer.Phone;
        }

        // Merge duplicate ProductId lines and sort ascending by ProductId to avoid lock deadlocks.
        var groupedItems = req.Items
            .GroupBy(i => i.ProductId)
            .OrderBy(g => g.Key)
            .Select(g =>
            {
                long totalQty = 0;
                foreach (var line in g)
                {
                    totalQty += line.Quantity;
                    if (totalQty > int.MaxValue)
                    {
                        throw new BusinessRuleException("Số lượng sản phẩm vượt quá giới hạn cho phép.");
                    }
                }

                return new { ProductId = g.Key, Quantity = (int)totalQty };
            })
            .ToList();

        var productIds = groupedItems.Select(x => x.ProductId).ToList();
        var products = await _db.Products
            .AsNoTracking()
            .Include(p => p.Unit)
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, ct);

        if (products.Count != productIds.Count)
        {
            var missingId = productIds.First(id => !products.ContainsKey(id));
            throw new NotFoundException($"Sản phẩm #{missingId} không tồn tại hoặc đã ngừng kinh doanh.");
        }

        var now = DateTime.UtcNow;
        decimal subtotal = 0m;
        var preparedLines = new List<(Product Product, int Quantity, decimal UnitPrice, decimal LineTotal)>(groupedItems.Count);

        foreach (var item in groupedItems)
        {
            var product = products[item.ProductId];
            if (product.Status != ProductStatus.Active)
            {
                throw new ConflictException($"Sản phẩm '{product.Name}' hiện không khả dụng để bán.");
            }

            var effectivePrice = (product.SalePrice.HasValue && product.SalePrice.Value < product.UnitPrice)
                ? product.SalePrice.Value
                : product.UnitPrice;
            var lineTotal = effectivePrice * item.Quantity;

            subtotal += lineTotal;
            preparedLines.Add((product, item.Quantity, effectivePrice, lineTotal));
        }

        Voucher? appliedVoucher = null;
        decimal discountAmount = 0m;
        if (!string.IsNullOrWhiteSpace(req.VoucherCode))
        {
            try
            {
                var calc = await _voucherService.ValidateAndCalculateAsync(
                    req.VoucherCode,
                    subtotal,
                    req.CustomerId,
                    now,
                    ct);
                appliedVoucher = calc.Voucher;
                discountAmount = calc.DiscountAmount;
            }
            catch (BusinessRuleException)
            {
                var normalizedVoucherCode = req.VoucherCode.Trim().ToUpperInvariant();
                var exhausted = await _db.Vouchers
                    .AsNoTracking()
                    .AnyAsync(
                        v => v.Code == normalizedVoucherCode
                             && v.IsActive
                             && now >= v.StartAt
                             && now <= v.EndAt
                             && subtotal >= v.MinOrderAmount
                             && v.UsageLimit != null
                             && v.UsedCount >= v.UsageLimit,
                        ct);

                if (exhausted)
                {
                    throw new ConflictException($"Mã giảm giá '{normalizedVoucherCode}' đã hết lượt sử dụng.");
                }

                throw;
            }
        }

        var totalAmount = Math.Max(0m, subtotal - discountAmount);
        decimal? cashReceived = null;
        decimal? changeAmount = null;

        if (req.PaymentMethod == PaymentMethod.Cash)
        {
            if (!req.CashReceived.HasValue || req.CashReceived.Value < totalAmount)
            {
                throw new BusinessRuleException("Tiền khách đưa phải lớn hơn hoặc bằng tổng tiền thanh toán.");
            }

            cashReceived = req.CashReceived.Value;
            changeAmount = cashReceived.Value - totalAmount;
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        var inventoryLogs = new List<InventoryTransaction>(preparedLines.Count);
        foreach (var line in preparedLines)
        {
            var affected = await _db.Database.ExecuteSqlInterpolatedAsync(
                $"""
                UPDATE Products
                SET StockQuantity = StockQuantity - {line.Quantity}, UpdatedAt = {now}
                WHERE Id = {line.Product.Id} AND IsDeleted = 0 AND Status = 'Active' AND StockQuantity >= {line.Quantity}
                """,
                ct);

            if (affected == 0)
            {
                await tx.RollbackAsync(ct);
                throw new ConflictException($"Sản phẩm '{line.Product.Name}' không đủ tồn kho.");
            }

            var stockAfter = await _db.Products
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(p => p.Id == line.Product.Id)
                .Select(p => p.StockQuantity)
                .FirstAsync(ct);

            inventoryLogs.Add(new InventoryTransaction
            {
                ProductId = line.Product.Id,
                ChangeQuantity = -line.Quantity,
                StockBefore = stockAfter + line.Quantity,
                StockAfter = stockAfter,
                Reason = InventoryReason.PosSale,
                CreatedByUserId = staffId,
                CreatedAt = now
            });
        }

        if (appliedVoucher is not null)
        {
            var voucherAffected = await _db.Database.ExecuteSqlInterpolatedAsync(
                $"""
                UPDATE Vouchers
                SET UsedCount = UsedCount + 1, UpdatedAt = {now}
                WHERE Id = {appliedVoucher.Id} AND IsActive = 1 AND IsDeleted = 0
                  AND {now} >= StartAt AND {now} <= EndAt
                  AND (UsageLimit IS NULL OR UsedCount < UsageLimit)
                """,
                ct);

            if (voucherAffected == 0)
            {
                await tx.RollbackAsync(ct);
                throw new ConflictException($"Mã giảm giá '{appliedVoucher.Code}' đã hết lượt sử dụng hoặc không còn hiệu lực.");
            }

            if (req.CustomerId.HasValue && appliedVoucher.UsageLimitPerUser.HasValue)
            {
                var usedByCustomer = await _db.SalesOrders
                    .AsNoTracking()
                    .CountAsync(
                        o => o.CustomerId == req.CustomerId.Value
                             && o.VoucherId == appliedVoucher.Id
                             && o.OrderStatus != OrderStatus.Cancelled,
                        ct);

                if (usedByCustomer >= appliedVoucher.UsageLimitPerUser.Value)
                {
                    await tx.RollbackAsync(ct);
                    throw new ConflictException($"Khách hàng đã sử dụng hết số lượt cho phép của mã giảm giá '{appliedVoucher.Code}'.");
                }
            }
        }

        var orderCode = await GenerateUniqueOrderCodeAsync(now, ct);

        var order = new SalesOrder
        {
            OrderCode = orderCode,
            Channel = SalesChannel.POS,
            CustomerId = req.CustomerId,
            StaffId = staffId,
            RecipientName = recipientName,
            RecipientPhone = recipientPhone,
            ShippingAddress = null,
            WardId = null,
            Note = note,
            Subtotal = subtotal,
            DiscountAmount = discountAmount,
            ShippingFee = 0m,
            TotalAmount = totalAmount,
            VoucherId = appliedVoucher?.Id,
            VoucherCodeSnapshot = appliedVoucher?.Code,
            PaymentMethod = req.PaymentMethod,
            PaymentStatus = PaymentStatus.Paid,
            PaymentExpiresAt = null,
            PaidAt = now,
            CompletedAt = now,
            OrderStatus = OrderStatus.Completed,
            CashReceived = cashReceived,
            ChangeAmount = changeAmount,
            CreatedAt = now,
            UpdatedAt = now,
            Items = preparedLines.Select(line => new SalesOrderItem
            {
                ProductId = line.Product.Id,
                ProductNameSnapshot = line.Product.Name,
                UnitNameSnapshot = line.Product.Unit.Name,
                UnitPriceSnapshot = line.UnitPrice,
                CostPriceSnapshot = line.Product.CostPrice,
                Quantity = line.Quantity,
                LineTotal = line.LineTotal
            }).ToList()
        };

        foreach (var log in inventoryLogs)
        {
            log.ReferenceCode = orderCode;
            log.Note = $"Bán tại quầy (POS) {orderCode}";
        }

        _db.SalesOrders.Add(order);
        _db.InventoryTransactions.AddRange(inventoryLogs);
        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var saved = await _db.SalesOrders
            .AsNoTracking()
            .Include(o => o.Items)
            .FirstAsync(o => o.Id == order.Id, ct);

        return MapToDto(saved);
    }

    private async Task<string> GenerateUniqueOrderCodeAsync(DateTime nowUtc, CancellationToken ct)
    {
        var prefix = $"POS{nowUtc:yyyyMMdd}-";
        for (var attempt = 0; attempt < 10; attempt++)
        {
            var candidate = prefix + GenerateRandomCode(6);
            var exists = await _db.SalesOrders
                .AsNoTracking()
                .AnyAsync(o => o.OrderCode == candidate, ct);
            if (!exists)
            {
                return candidate;
            }
        }

        return $"{prefix}{GenerateRandomCode(8)}";
    }

    private static string GenerateRandomCode(int length)
    {
        Span<byte> bytes = stackalloc byte[length];
        RandomNumberGenerator.Fill(bytes);
        Span<char> chars = stackalloc char[length];
        for (var i = 0; i < length; i++)
        {
            chars[i] = OrderCodeAlphabet[bytes[i] % OrderCodeAlphabet.Length];
        }

        return new string(chars);
    }

    private static SalesOrderDto MapToDto(SalesOrder order) =>
        new()
        {
            Id = order.Id,
            OrderCode = order.OrderCode,
            Channel = order.Channel,
            CustomerId = order.CustomerId,
            StaffId = order.StaffId,
            RecipientName = order.RecipientName,
            RecipientPhone = order.RecipientPhone,
            ShippingAddress = order.ShippingAddress,
            WardId = order.WardId,
            Note = order.Note,
            Subtotal = order.Subtotal,
            DiscountAmount = order.DiscountAmount,
            ShippingFee = order.ShippingFee,
            TotalAmount = order.TotalAmount,
            VoucherId = order.VoucherId,
            VoucherCodeSnapshot = order.VoucherCodeSnapshot,
            PaymentMethod = order.PaymentMethod,
            PaymentStatus = order.PaymentStatus,
            PaymentTransactionRef = order.PaymentTransactionRef,
            PaymentExpiresAt = order.PaymentExpiresAt,
            PaidAt = order.PaidAt,
            CompletedAt = order.CompletedAt,
            OrderStatus = order.OrderStatus,
            CancelReason = order.CancelReason,
            CashReceived = order.CashReceived,
            ChangeAmount = order.ChangeAmount,
            CreatedAt = order.CreatedAt,
            UpdatedAt = order.UpdatedAt,
            Items = order.Items
                .OrderBy(i => i.Id)
                .Select(i => new SalesOrderItemDto
                {
                    Id = i.Id,
                    ProductId = i.ProductId,
                    ProductNameSnapshot = i.ProductNameSnapshot,
                    UnitNameSnapshot = i.UnitNameSnapshot,
                    UnitPriceSnapshot = i.UnitPriceSnapshot,
                    Quantity = i.Quantity,
                    LineTotal = i.LineTotal
                })
                .ToList()
        };
}
