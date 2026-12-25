using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.DTOs.Orders;
using ShopGiaiKhat.Api.Services.Vouchers;

namespace ShopGiaiKhat.Api.Services.Orders;

public sealed class SalesOrderService : ISalesOrderService
{
    private const decimal FreeShippingThreshold = 200_000m;
    private const decimal StandardShippingFee = 20_000m;
    private const string OrderCodeAlphabet = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";

    private readonly AppDbContext _db;
    private readonly IVoucherService _voucherService;

    public SalesOrderService(AppDbContext db, IVoucherService voucherService)
    {
        _db = db;
        _voucherService = voucherService;
    }

    public async Task<SalesOrderDto> CreateOnlineOrderAsync(
        int customerId,
        CreateOnlineOrderRequest req,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(req);

        if (req.Items is null || req.Items.Count == 0)
        {
            throw new BusinessRuleException("Đơn hàng phải có ít nhất 1 sản phẩm.");
        }

        if (req.Items.Any(i => i.ProductId <= 0 || i.Quantity <= 0))
        {
            throw new BusinessRuleException("Sản phẩm hoặc số lượng đặt hàng không hợp lệ.");
        }

        if (req.PaymentMethod is not (PaymentMethod.COD or PaymentMethod.VietQR or PaymentMethod.VNPay))
        {
            throw new BusinessRuleException("Phương thức thanh toán không hợp lệ cho đơn hàng online.");
        }

        var recipientName = req.RecipientName?.Trim() ?? string.Empty;
        var recipientPhone = req.RecipientPhone?.Trim() ?? string.Empty;
        var shippingAddress = req.ShippingAddress?.Trim() ?? string.Empty;
        var note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim();

        if (string.IsNullOrWhiteSpace(recipientName) || recipientName.Length > 100)
        {
            throw new BusinessRuleException("Tên người nhận là bắt buộc và tối đa 100 ký tự.");
        }

        if (string.IsNullOrWhiteSpace(recipientPhone) || recipientPhone.Length > 15)
        {
            throw new BusinessRuleException("Số điện thoại người nhận là bắt buộc và tối đa 15 ký tự.");
        }

        if (string.IsNullOrWhiteSpace(shippingAddress) || shippingAddress.Length > 255)
        {
            throw new BusinessRuleException("Địa chỉ giao hàng là bắt buộc và tối đa 255 ký tự.");
        }

        if (note is { Length: > 500 })
        {
            throw new BusinessRuleException("Ghi chú đơn hàng tối đa 500 ký tự.");
        }

        var wardExists = await _db.Wards
            .AsNoTracking()
            .AnyAsync(w => w.Id == req.WardId, ct);
        if (!wardExists)
        {
            throw new BusinessRuleException("Phường/Xã giao hàng không tồn tại.");
        }

        // Group duplicate ProductId lines (sum quantities) and sort ascending by ProductId to prevent deadlocks.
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

        var now = NormalizeUtc(DateTime.UtcNow);
        decimal subtotal = 0m;
        var preparedLines = new List<(Product Product, int Quantity, decimal UnitPrice, decimal LineTotal)>(groupedItems.Count);

        foreach (var item in groupedItems)
        {
            var product = products[item.ProductId];
            if (product.Status != ProductStatus.Active)
            {
                throw new ConflictException($"Sản phẩm '{product.Name}' hiện không khả dụng để đặt hàng.");
            }

            var effectivePrice = (product.SalePrice.HasValue && product.SalePrice.Value < product.UnitPrice)
                ? product.SalePrice.Value
                : product.UnitPrice;
            var lineTotal = effectivePrice * item.Quantity;

            subtotal += lineTotal;
            preparedLines.Add((product, item.Quantity, effectivePrice, lineTotal));
        }

        var shippingFee = subtotal >= FreeShippingThreshold ? 0m : StandardShippingFee;

        Voucher? appliedVoucher = null;
        decimal discountAmount = 0m;
        if (!string.IsNullOrWhiteSpace(req.VoucherCode))
        {
            try
            {
                var calc = await _voucherService.ValidateAndCalculateAsync(
                    req.VoucherCode,
                    subtotal,
                    customerId,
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

        var totalAmount = Math.Max(0m, subtotal - discountAmount + shippingFee);
        DateTime? paymentExpiresAt = req.PaymentMethod switch
        {
            PaymentMethod.VNPay => now.AddMinutes(15),
            PaymentMethod.VietQR => now.AddMinutes(30),
            PaymentMethod.COD => null,
            _ => null
        };

        SalesOrder order;
        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        // First write statement acquires the write lock immediately (prevents SQLite read-to-write upgrade deadlock).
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
                Reason = InventoryReason.OnlineSale,
                CreatedByUserId = customerId,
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

            if (appliedVoucher.UsageLimitPerUser.HasValue)
            {
                var usedByCustomer = await _db.SalesOrders
                    .AsNoTracking()
                    .CountAsync(
                        o => o.CustomerId == customerId
                             && o.VoucherId == appliedVoucher.Id
                             && o.OrderStatus != OrderStatus.Cancelled,
                        ct);

                if (usedByCustomer >= appliedVoucher.UsageLimitPerUser.Value)
                {
                    await tx.RollbackAsync(ct);
                    throw new ConflictException($"Bạn đã sử dụng hết số lượt cho phép của mã giảm giá '{appliedVoucher.Code}'.");
                }
            }
        }

        var orderCode = await GenerateUniqueOrderCodeAsync(now, ct);

        order = new SalesOrder
        {
            OrderCode = orderCode,
            Channel = SalesChannel.Online,
            CustomerId = customerId,
            RecipientName = recipientName,
            RecipientPhone = recipientPhone,
            ShippingAddress = shippingAddress,
            WardId = req.WardId,
            Note = note,
            Subtotal = subtotal,
            DiscountAmount = discountAmount,
            ShippingFee = shippingFee,
            TotalAmount = totalAmount,
            VoucherId = appliedVoucher?.Id,
            VoucherCodeSnapshot = appliedVoucher?.Code,
            PaymentMethod = req.PaymentMethod,
            PaymentStatus = PaymentStatus.Pending,
            PaymentExpiresAt = paymentExpiresAt,
            OrderStatus = OrderStatus.Pending,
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
            log.Note = $"Đặt hàng online {orderCode}";
        }

        _db.SalesOrders.Add(order);
        _db.InventoryTransactions.AddRange(inventoryLogs);
        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return await LoadOrderDtoByIdAsync(order.Id, ct);
    }

    public async Task<PagedResult<SalesOrderDto>> GetMyOrdersAsync(
        int customerId,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _db.SalesOrders
            .AsNoTracking()
            .Where(o => o.CustomerId == customerId);

        var totalCount = await query.CountAsync(ct);
        var orders = await query
            .Include(o => o.Items)
            .Include(o => o.Ward)
                .ThenInclude(w => w!.Province)
            .OrderByDescending(o => o.CreatedAt)
            .ThenByDescending(o => o.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return new PagedResult<SalesOrderDto>(
            orders.Select(MapToDto).ToList(),
            totalCount,
            page,
            pageSize);
    }

    public async Task<SalesOrderDto> GetOrderByCodeAsync(
        string orderCode,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(orderCode))
        {
            throw new NotFoundException("Không tìm thấy đơn hàng.");
        }

        var normalizedCode = orderCode.Trim();
        var order = await _db.SalesOrders
            .AsNoTracking()
            .Include(o => o.Items)
            .Include(o => o.Ward)
                .ThenInclude(w => w!.Province)
            .FirstOrDefaultAsync(o => o.OrderCode == normalizedCode, ct);

        if (order is null)
        {
            throw new NotFoundException($"Không tìm thấy đơn hàng '{normalizedCode}'.");
        }

        if (actorRole == UserRole.Customer && order.CustomerId != actorUserId)
        {
            throw new ForbiddenException("Bạn không có quyền xem đơn hàng này.");
        }

        return MapToDto(order);
    }

    public async Task<PagedResult<SalesOrderDto>> GetAdminOrdersAsync(
        OrderQueryParams queryParams,
        CancellationToken ct = default)
    {
        var page = Math.Max(1, queryParams.Page);
        var pageSize = Math.Clamp(queryParams.PageSize, 1, 100);

        var query = _db.SalesOrders.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(queryParams.Search))
        {
            var term = queryParams.Search.Trim().ToLowerInvariant();
            query = query.Where(o =>
                o.OrderCode.ToLower().Contains(term) ||
                o.RecipientName.ToLower().Contains(term) ||
                o.RecipientPhone.ToLower().Contains(term));
        }

        if (queryParams.OrderStatus.HasValue)
        {
            query = query.Where(o => o.OrderStatus == queryParams.OrderStatus.Value);
        }

        if (queryParams.PaymentStatus.HasValue)
        {
            query = query.Where(o => o.PaymentStatus == queryParams.PaymentStatus.Value);
        }

        if (queryParams.Channel.HasValue)
        {
            query = query.Where(o => o.Channel == queryParams.Channel.Value);
        }

        if (queryParams.PaymentMethod.HasValue)
        {
            query = query.Where(o => o.PaymentMethod == queryParams.PaymentMethod.Value);
        }

        if (queryParams.FromDate.HasValue)
        {
            var from = NormalizeUtc(queryParams.FromDate.Value);
            query = query.Where(o => o.CreatedAt >= from);
        }

        if (queryParams.ToDate.HasValue)
        {
            var to = NormalizeUtc(queryParams.ToDate.Value);
            query = query.Where(o => o.CreatedAt <= to);
        }

        var totalCount = await query.CountAsync(ct);
        var orders = await query
            .Include(o => o.Items)
            .Include(o => o.Ward)
                .ThenInclude(w => w!.Province)
            .OrderByDescending(o => o.CreatedAt)
            .ThenByDescending(o => o.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return new PagedResult<SalesOrderDto>(
            orders.Select(MapToDto).ToList(),
            totalCount,
            page,
            pageSize);
    }

    public async Task<SalesOrderDto> CancelOrderAsync(
        int orderId,
        int actorUserId,
        UserRole actorRole,
        string? reason,
        CancellationToken ct = default)
    {
        var snapshot = await _db.SalesOrders
            .AsNoTracking()
            .Where(o => o.Id == orderId)
            .Select(o => new
            {
                o.Id,
                o.OrderCode,
                o.CustomerId,
                o.VoucherId,
                o.OrderStatus,
                o.PaymentStatus
            })
            .FirstOrDefaultAsync(ct);

        if (snapshot is null)
        {
            throw new NotFoundException($"Không tìm thấy đơn hàng #{orderId}.");
        }

        if (actorRole == UserRole.Customer)
        {
            if (snapshot.CustomerId != actorUserId)
            {
                throw new ForbiddenException("Bạn không có quyền hủy đơn hàng này.");
            }

            if (snapshot.OrderStatus != OrderStatus.Pending || snapshot.PaymentStatus != PaymentStatus.Pending)
            {
                throw new ConflictException("Chỉ có thể hủy đơn hàng đang chờ xác nhận và chưa thanh toán.");
            }
        }
        else if (actorRole is not (UserRole.Admin or UserRole.Cashier))
        {
            throw new ForbiddenException("Bạn không có quyền hủy đơn hàng.");
        }
        else
        {
            if (snapshot.PaymentStatus == PaymentStatus.Paid)
            {
                throw new ConflictException("Đơn hàng đã thanh toán, vui lòng sử dụng chức năng hoàn tiền (Admin).");
            }

            if (snapshot.OrderStatus is not (OrderStatus.Pending or OrderStatus.Confirmed))
            {
                throw new ConflictException($"Không thể hủy đơn hàng ở trạng thái '{snapshot.OrderStatus}'.");
            }
        }

        var normalizedReason = string.IsNullOrWhiteSpace(reason)
            ? (actorRole == UserRole.Customer ? "Khách hàng hủy đơn" : "Nhân viên hủy đơn")
            : reason.Trim();
        if (normalizedReason.Length > 255)
        {
            normalizedReason = normalizedReason[..255];
        }

        var now = NormalizeUtc(DateTime.UtcNow);
        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        int claimed;
        if (actorRole == UserRole.Customer)
        {
            claimed = await _db.SalesOrders
                .Where(o => o.Id == orderId
                            && o.CustomerId == actorUserId
                            && o.OrderStatus == OrderStatus.Pending
                            && o.PaymentStatus == PaymentStatus.Pending)
                .ExecuteUpdateAsync(
                    s => s
                        .SetProperty(o => o.OrderStatus, OrderStatus.Cancelled)
                        .SetProperty(o => o.CancelReason, normalizedReason)
                        .SetProperty(o => o.UpdatedAt, now),
                    ct);
        }
        else
        {
            claimed = await _db.SalesOrders
                .Where(o => o.Id == orderId
                            && (o.OrderStatus == OrderStatus.Pending || o.OrderStatus == OrderStatus.Confirmed)
                            && o.PaymentStatus == PaymentStatus.Pending)
                .ExecuteUpdateAsync(
                    s => s
                        .SetProperty(o => o.OrderStatus, OrderStatus.Cancelled)
                        .SetProperty(o => o.CancelReason, normalizedReason)
                        .SetProperty(o => o.UpdatedAt, now),
                    ct);
        }

        if (claimed == 0)
        {
            await tx.RollbackAsync(ct);
            throw new ConflictException("Đơn hàng đã thay đổi trạng thái hoặc không thể hủy.");
        }

        await RestockAndReleaseVoucherAsync(
            orderId,
            snapshot.OrderCode,
            snapshot.VoucherId,
            actorUserId,
            $"Hoàn kho do hủy đơn {snapshot.OrderCode}",
            now,
            ct);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return await LoadOrderDtoByIdAsync(orderId, ct);
    }

    public async Task<SalesOrderDto> RefundOrderAsync(
        int orderId,
        int adminUserId,
        string reason,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new BusinessRuleException("Vui lòng nhập lý do hoàn tiền.");
        }

        var normalizedReason = reason.Trim();
        if (normalizedReason.Length > 255)
        {
            throw new BusinessRuleException("Lý do hoàn tiền tối đa 255 ký tự.");
        }

        var now = NormalizeUtc(DateTime.UtcNow);
        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        var claimed = await _db.SalesOrders
            .Where(o => o.Id == orderId
                        && o.PaymentStatus == PaymentStatus.Paid
                        && o.OrderStatus != OrderStatus.Cancelled)
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(o => o.PaymentStatus, PaymentStatus.Refunded)
                    .SetProperty(o => o.OrderStatus, OrderStatus.Cancelled)
                    .SetProperty(o => o.CancelReason, normalizedReason)
                    .SetProperty(o => o.UpdatedAt, now),
                ct);

        if (claimed == 0)
        {
            await tx.RollbackAsync(ct);

            var existing = await _db.SalesOrders
                .AsNoTracking()
                .Where(o => o.Id == orderId)
                .Select(o => new { o.PaymentStatus, o.OrderStatus })
                .FirstOrDefaultAsync(ct);

            if (existing is null)
            {
                throw new NotFoundException($"Không tìm thấy đơn hàng #{orderId}.");
            }

            throw new ConflictException(
                $"Không thể hoàn tiền đơn hàng ở trạng thái '{existing.OrderStatus}' / thanh toán '{existing.PaymentStatus}'.");
        }

        var snapshot = await _db.SalesOrders
            .AsNoTracking()
            .Where(o => o.Id == orderId)
            .Select(o => new { o.OrderCode, o.VoucherId })
            .FirstAsync(ct);

        await RestockAndReleaseVoucherAsync(
            orderId,
            snapshot.OrderCode,
            snapshot.VoucherId,
            adminUserId,
            $"Hoàn kho do hoàn tiền đơn {snapshot.OrderCode}",
            now,
            ct);

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return await LoadOrderDtoByIdAsync(orderId, ct);
    }

    public async Task<SalesOrderDto> ConfirmPaymentAsync(
        int orderId,
        int staffId,
        string? transactionRef = null,
        CancellationToken ct = default)
    {
        var normalizedRef = string.IsNullOrWhiteSpace(transactionRef) ? null : transactionRef.Trim();
        if (normalizedRef is { Length: > 100 })
        {
            throw new BusinessRuleException("Mã giao dịch thanh toán tối đa 100 ký tự.");
        }

        var now = NormalizeUtc(DateTime.UtcNow);
        var claimed = await _db.SalesOrders
            .Where(o => o.Id == orderId
                        && o.PaymentStatus == PaymentStatus.Pending
                        && o.OrderStatus != OrderStatus.Cancelled
                        && (o.PaymentMethod == PaymentMethod.VietQR || o.PaymentMethod == PaymentMethod.COD))
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(o => o.PaymentStatus, PaymentStatus.Paid)
                    .SetProperty(o => o.PaidAt, now)
                    .SetProperty(o => o.PaymentExpiresAt, (DateTime?)null)
                    .SetProperty(o => o.PaymentTransactionRef, normalizedRef)
                    .SetProperty(o => o.UpdatedAt, now),
                ct);

        if (claimed == 0)
        {
            var existing = await _db.SalesOrders
                .AsNoTracking()
                .Where(o => o.Id == orderId)
                .Select(o => new { o.OrderStatus, o.PaymentStatus, o.PaymentMethod })
                .FirstOrDefaultAsync(ct);

            if (existing is null)
            {
                throw new NotFoundException($"Không tìm thấy đơn hàng #{orderId}.");
            }

            if (existing.PaymentMethod is not (PaymentMethod.VietQR or PaymentMethod.COD))
            {
                throw new ConflictException($"Chỉ xác nhận thanh toán thủ công cho đơn VietQR hoặc COD.");
            }

            throw new ConflictException(
                $"Không thể xác nhận thanh toán cho đơn ở trạng thái '{existing.OrderStatus}' / thanh toán '{existing.PaymentStatus}'.");
        }

        return await LoadOrderDtoByIdAsync(orderId, ct);
    }

    public async Task<SalesOrderDto> UpdateOrderStatusAsync(
        int orderId,
        OrderStatus nextStatus,
        int staffId,
        UserRole actorRole,
        string? cancelReason = null,
        CancellationToken ct = default)
    {
        if (!Enum.IsDefined(nextStatus))
        {
            throw new BusinessRuleException("Trạng thái đơn hàng không hợp lệ.");
        }

        if (nextStatus == OrderStatus.Cancelled)
        {
            return await CancelOrderAsync(orderId, staffId, actorRole, cancelReason, ct);
        }

        var current = await _db.SalesOrders
            .AsNoTracking()
            .Where(o => o.Id == orderId)
            .Select(o => new { o.Id, o.OrderStatus, o.PaymentMethod, o.PaymentStatus })
            .FirstOrDefaultAsync(ct);

        if (current is null)
        {
            throw new NotFoundException($"Không tìm thấy đơn hàng #{orderId}.");
        }

        if (!IsValidForwardTransition(current.OrderStatus, nextStatus))
        {
            throw new BusinessRuleException(
                $"Không thể chuyển trạng thái đơn hàng từ '{current.OrderStatus}' sang '{nextStatus}'.");
        }

        var isOnlinePayment = current.PaymentMethod is PaymentMethod.VietQR or PaymentMethod.VNPay;
        if (isOnlinePayment && current.PaymentStatus != PaymentStatus.Paid)
        {
            throw new BusinessRuleException(
                "Đơn hàng thanh toán trực tuyến chưa được thanh toán, không thể chuyển trạng thái xử lý.");
        }

        var now = NormalizeUtc(DateTime.UtcNow);
        int claimed;

        if (nextStatus == OrderStatus.Completed)
        {
            if (current.PaymentMethod == PaymentMethod.COD && current.PaymentStatus == PaymentStatus.Pending)
            {
                claimed = await _db.SalesOrders
                    .Where(o => o.Id == orderId
                                && o.OrderStatus == current.OrderStatus
                                && o.PaymentMethod == PaymentMethod.COD
                                && o.PaymentStatus == PaymentStatus.Pending)
                    .ExecuteUpdateAsync(
                        s => s
                            .SetProperty(o => o.OrderStatus, OrderStatus.Completed)
                            .SetProperty(o => o.CompletedAt, now)
                            .SetProperty(o => o.PaymentStatus, PaymentStatus.Paid)
                            .SetProperty(o => o.PaidAt, now)
                            .SetProperty(o => o.UpdatedAt, now),
                        ct);
            }
            else if (isOnlinePayment)
            {
                claimed = await _db.SalesOrders
                    .Where(o => o.Id == orderId
                                && o.OrderStatus == current.OrderStatus
                                && o.PaymentStatus == PaymentStatus.Paid)
                    .ExecuteUpdateAsync(
                        s => s
                            .SetProperty(o => o.OrderStatus, OrderStatus.Completed)
                            .SetProperty(o => o.CompletedAt, now)
                            .SetProperty(o => o.UpdatedAt, now),
                        ct);
            }
            else
            {
                claimed = await _db.SalesOrders
                    .Where(o => o.Id == orderId && o.OrderStatus == current.OrderStatus)
                    .ExecuteUpdateAsync(
                        s => s
                            .SetProperty(o => o.OrderStatus, OrderStatus.Completed)
                            .SetProperty(o => o.CompletedAt, now)
                            .SetProperty(o => o.UpdatedAt, now),
                        ct);
            }
        }
        else if (isOnlinePayment)
        {
            claimed = await _db.SalesOrders
                .Where(o => o.Id == orderId
                            && o.OrderStatus == current.OrderStatus
                            && o.PaymentStatus == PaymentStatus.Paid)
                .ExecuteUpdateAsync(
                    s => s
                        .SetProperty(o => o.OrderStatus, nextStatus)
                        .SetProperty(o => o.UpdatedAt, now),
                    ct);
        }
        else
        {
            claimed = await _db.SalesOrders
                .Where(o => o.Id == orderId && o.OrderStatus == current.OrderStatus)
                .ExecuteUpdateAsync(
                    s => s
                        .SetProperty(o => o.OrderStatus, nextStatus)
                        .SetProperty(o => o.UpdatedAt, now),
                    ct);
        }

        if (claimed == 0)
        {
            throw new ConflictException("Trạng thái đơn hàng đã bị thay đổi đồng thời. Vui lòng tải lại.");
        }

        return await LoadOrderDtoByIdAsync(orderId, ct);
    }

    public async Task<SalesOrder> GetOrderForInvoiceAsync(
        int orderId,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct = default)
    {
        var order = await _db.SalesOrders
            .AsNoTracking()
            .Include(o => o.Items)
            .Include(o => o.Staff)
            .Include(o => o.Ward)
                .ThenInclude(w => w!.Province)
            .FirstOrDefaultAsync(o => o.Id == orderId, ct);

        if (order is null)
        {
            throw new NotFoundException($"Không tìm thấy đơn hàng #{orderId}.");
        }

        if (actorRole == UserRole.Customer && order.CustomerId != actorUserId)
        {
            throw new ForbiddenException("Bạn không có quyền xuất hóa đơn cho đơn hàng này.");
        }

        if (actorRole is not (UserRole.Customer or UserRole.Admin or UserRole.Cashier))
        {
            throw new ForbiddenException("Bạn không có quyền xuất hóa đơn cho đơn hàng này.");
        }

        return order;
    }

    public async Task<int> ExpireUnpaidOrdersAsync(DateTime nowUtc, CancellationToken ct = default)
    {
        var checkTime = NormalizeUtc(nowUtc);

        var candidateOrders = await _db.SalesOrders
            .AsNoTracking()
            .Where(o => (o.OrderStatus == OrderStatus.Pending || o.OrderStatus == OrderStatus.Confirmed)
                        && o.PaymentStatus == PaymentStatus.Pending
                        && (o.PaymentMethod == PaymentMethod.VietQR || o.PaymentMethod == PaymentMethod.VNPay)
                        && o.PaymentExpiresAt != null
                        && o.PaymentExpiresAt <= checkTime)
            .Select(o => new { o.Id, o.OrderCode, o.VoucherId })
            .ToListAsync(ct);

        var expiredCount = 0;

        foreach (var candidate in candidateOrders)
        {
            await using var tx = await _db.Database.BeginTransactionAsync(ct);

            var claimed = await _db.SalesOrders
                .Where(o => o.Id == candidate.Id
                            && (o.OrderStatus == OrderStatus.Pending || o.OrderStatus == OrderStatus.Confirmed)
                            && o.PaymentStatus == PaymentStatus.Pending
                            && (o.PaymentMethod == PaymentMethod.VietQR || o.PaymentMethod == PaymentMethod.VNPay)
                            && o.PaymentExpiresAt != null
                            && o.PaymentExpiresAt <= checkTime)
                .ExecuteUpdateAsync(
                    s => s
                        .SetProperty(o => o.OrderStatus, OrderStatus.Cancelled)
                        .SetProperty(o => o.CancelReason, "Quá hạn thanh toán")
                        .SetProperty(o => o.UpdatedAt, checkTime),
                    ct);

            if (claimed == 0)
            {
                await tx.RollbackAsync(ct);
                continue;
            }

            await RestockAndReleaseVoucherAsync(
                candidate.Id,
                candidate.OrderCode,
                candidate.VoucherId,
                actorUserId: null,
                $"Hủy đơn quá hạn thanh toán {candidate.OrderCode}",
                checkTime,
                ct);

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            expiredCount++;
        }

        return expiredCount;
    }

    private async Task RestockAndReleaseVoucherAsync(
        int orderId,
        string orderCode,
        int? voucherId,
        int? actorUserId,
        string note,
        DateTime now,
        CancellationToken ct)
    {
        var items = await _db.SalesOrderItems
            .AsNoTracking()
            .Where(i => i.SalesOrderId == orderId)
            .GroupBy(i => i.ProductId)
            .OrderBy(g => g.Key)
            .Select(g => new { ProductId = g.Key, Quantity = g.Sum(x => x.Quantity) })
            .ToListAsync(ct);

        foreach (var item in items)
        {
            // Intentionally omits IsDeleted = 0 so stock stays accurate even for soft-deleted products.
            await _db.Database.ExecuteSqlInterpolatedAsync(
                $"""
                UPDATE Products
                SET StockQuantity = StockQuantity + {item.Quantity}, UpdatedAt = {now}
                WHERE Id = {item.ProductId}
                """,
                ct);

            var stockAfter = await _db.Products
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(p => p.Id == item.ProductId)
                .Select(p => p.StockQuantity)
                .FirstAsync(ct);

            _db.InventoryTransactions.Add(new InventoryTransaction
            {
                ProductId = item.ProductId,
                ChangeQuantity = item.Quantity,
                StockBefore = stockAfter - item.Quantity,
                StockAfter = stockAfter,
                Reason = InventoryReason.OrderCancelRestock,
                ReferenceCode = orderCode,
                CreatedByUserId = actorUserId,
                Note = note.Length > 255 ? note[..255] : note,
                CreatedAt = now
            });
        }

        if (voucherId.HasValue)
        {
            await _db.Database.ExecuteSqlInterpolatedAsync(
                $"""
                UPDATE Vouchers
                SET UsedCount = UsedCount - 1, UpdatedAt = {now}
                WHERE Id = {voucherId.Value} AND UsedCount > 0
                """,
                ct);
        }
    }

    private async Task<string> GenerateUniqueOrderCodeAsync(DateTime nowUtc, CancellationToken ct)
    {
        var prefix = $"DH{nowUtc:yyyyMMdd}-";
        for (var attempt = 0; attempt < 10; attempt++)
        {
            var suffix = GenerateRandomCode(6);
            var candidate = prefix + suffix;
            var exists = await _db.SalesOrders
                .AsNoTracking()
                .AnyAsync(o => o.OrderCode == candidate, ct);
            if (!exists)
            {
                return candidate;
            }
        }

        // Extremely unlikely fallback: 8 random chars (still <= 30 chars).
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

    private async Task<SalesOrderDto> LoadOrderDtoByIdAsync(int orderId, CancellationToken ct)
    {
        var order = await _db.SalesOrders
            .AsNoTracking()
            .Include(o => o.Items)
            .Include(o => o.Ward)
                .ThenInclude(w => w!.Province)
            .FirstAsync(o => o.Id == orderId, ct);

        return MapToDto(order);
    }

    private static bool IsValidForwardTransition(OrderStatus current, OrderStatus next) =>
        (current, next) switch
        {
            (OrderStatus.Pending, OrderStatus.Confirmed) => true,
            (OrderStatus.Confirmed, OrderStatus.Packing) => true,
            (OrderStatus.Packing, OrderStatus.Shipping) => true,
            (OrderStatus.Shipping, OrderStatus.Completed) => true,
            _ => false
        };

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };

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
            WardName = order.Ward?.Name,
            ProvinceName = order.Ward?.Province?.Name,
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
