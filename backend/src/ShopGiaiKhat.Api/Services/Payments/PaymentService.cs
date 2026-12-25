using System.Globalization;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Data;
using ShopGiaiKhat.Api.Data.Entities;
using ShopGiaiKhat.Api.Helpers;

namespace ShopGiaiKhat.Api.Services.Payments;

public sealed class PaymentService : IPaymentService
{
    private readonly AppDbContext _db;
    private readonly VietQrHelper _vietQrHelper;
    private readonly VnpayHelper _vnpayHelper;
    private readonly IHostEnvironment _env;

    public PaymentService(
        AppDbContext db,
        VietQrHelper vietQrHelper,
        VnpayHelper vnpayHelper,
        IHostEnvironment env)
    {
        _db = db;
        _vietQrHelper = vietQrHelper;
        _vnpayHelper = vnpayHelper;
        _env = env;
    }

    public bool IsMockGatewayEnabled =>
        _vnpayHelper.Settings.UseMockGateway &&
        (_env.IsDevelopment() || _env.IsEnvironment("Testing"));

    public async Task<VietQrInfoDto> GetVietQrInfoAsync(
        string orderCode,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct = default)
    {
        var order = await LoadOrderWithAccessCheckAsync(orderCode, actorUserId, actorRole, ct);

        if (order.PaymentMethod != PaymentMethod.VietQR)
        {
            throw new BusinessRuleException("Đơn hàng này không sử dụng phương thức thanh toán VietQR.");
        }

        var settings = _vietQrHelper.Settings;
        var qrUrl = _vietQrHelper.BuildQrUrl(order.OrderCode, order.TotalAmount);

        return new VietQrInfoDto
        {
            OrderCode = order.OrderCode,
            Amount = order.TotalAmount,
            BankId = settings.BankId,
            AccountNo = settings.AccountNo,
            AccountName = settings.AccountName,
            Template = string.IsNullOrWhiteSpace(settings.Template) ? "compact2" : settings.Template,
            QrUrl = qrUrl,
            ExpiresAt = order.PaymentExpiresAt,
            PaymentStatus = order.PaymentStatus,
            OrderStatus = order.OrderStatus
        };
    }

    public async Task<VnpayCreateResultDto> CreateVnpayPaymentAsync(
        string orderCode,
        int actorUserId,
        UserRole actorRole,
        string clientIp,
        CancellationToken ct = default)
    {
        var order = await LoadOrderWithAccessCheckAsync(orderCode, actorUserId, actorRole, ct);

        if (order.PaymentMethod != PaymentMethod.VNPay)
        {
            throw new BusinessRuleException("Đơn hàng này không sử dụng phương thức thanh toán VNPay.");
        }

        var now = DateTime.UtcNow;
        if (order.PaymentStatus != PaymentStatus.Pending ||
            order.OrderStatus is not (OrderStatus.Pending or OrderStatus.Confirmed))
        {
            throw new ConflictException("Đơn hàng không ở trạng thái chờ thanh toán VNPay.");
        }

        if (order.PaymentExpiresAt.HasValue && NormalizeUtc(order.PaymentExpiresAt.Value) <= now)
        {
            throw new ConflictException("Đơn hàng đã quá hạn thanh toán VNPay.");
        }

        var isMock = IsMockGatewayEnabled;
        string paymentUrl;
        if (isMock)
        {
            var amountInt = decimal.ToInt64(decimal.Round(order.TotalAmount, 0, MidpointRounding.AwayFromZero));
            paymentUrl = $"/payments/vnpay-mock?orderCode={Uri.EscapeDataString(order.OrderCode)}&amount={amountInt.ToString(CultureInfo.InvariantCulture)}";
        }
        else
        {
            paymentUrl = _vnpayHelper.CreatePaymentUrl(order, clientIp, now);
        }

        return new VnpayCreateResultDto
        {
            PaymentUrl = paymentUrl,
            IsMock = isMock,
            OrderCode = order.OrderCode,
            Amount = order.TotalAmount,
            ExpiresAt = order.PaymentExpiresAt
        };
    }

    public async Task<VnpayMockSignResultDto> CreateMockSignedCallbackAsync(
        VnpayMockSignRequest request,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct = default)
    {
        if (!IsMockGatewayEnabled)
        {
            throw new NotFoundException("Chế độ VNPay Mock không được bật.");
        }

        ArgumentNullException.ThrowIfNull(request);
        var order = await LoadOrderWithAccessCheckAsync(request.OrderCode, actorUserId, actorRole, ct);

        if (order.PaymentMethod != PaymentMethod.VNPay)
        {
            throw new BusinessRuleException("Đơn hàng này không sử dụng phương thức thanh toán VNPay.");
        }

        var responseCode = request.Success
            ? "00"
            : (string.IsNullOrWhiteSpace(request.ResponseCode) ? "24" : request.ResponseCode.Trim());
        var transactionStatus = request.Success
            ? "00"
            : (string.IsNullOrWhiteSpace(request.TransactionStatus) ? "02" : request.TransactionStatus.Trim());
        var transactionNo = string.IsNullOrWhiteSpace(request.TransactionNo)
            ? $"MOCK{DateTime.UtcNow:yyyyMMddHHmmssfff}"
            : request.TransactionNo.Trim();

        var signedQuery = _vnpayHelper.BuildSignedCallbackQuery(
            order.OrderCode,
            order.TotalAmount,
            responseCode,
            transactionStatus,
            transactionNo,
            DateTime.UtcNow);

        return new VnpayMockSignResultDto
        {
            CallbackUrl = $"/api/v1/payments/vnpay-return?{signedQuery}",
            IpnUrl = $"/api/v1/payments/vnpay-ipn?{signedQuery}"
        };
    }

    public async Task<VnpayCallbackResult> ProcessVnpayCallbackAsync(
        IQueryCollection query,
        CancellationToken ct = default)
    {
        if (!_vnpayHelper.VerifySignature(query))
        {
            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.InvalidSignature,
                IsSuccess = false,
                RspCode = "97",
                Message = "Invalid signature"
            };
        }

        var orderCode = query["vnp_TxnRef"].ToString().Trim();
        var rawAmount = query["vnp_Amount"].ToString().Trim();
        var responseCode = query["vnp_ResponseCode"].ToString().Trim();
        var transactionStatus = query["vnp_TransactionStatus"].ToString().Trim();
        var transactionNo = query["vnp_TransactionNo"].ToString().Trim();
        var tmnCode = query["vnp_TmnCode"].ToString().Trim();

        if (string.IsNullOrWhiteSpace(orderCode) ||
            string.IsNullOrWhiteSpace(responseCode) ||
            string.IsNullOrWhiteSpace(transactionStatus) ||
            !long.TryParse(rawAmount, NumberStyles.Integer, CultureInfo.InvariantCulture, out var vnpAmount) ||
            vnpAmount <= 0)
        {
            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.InvalidParameters,
                IsSuccess = false,
                OrderCode = string.IsNullOrWhiteSpace(orderCode) ? null : orderCode,
                RspCode = "99",
                Message = "Invalid callback parameters"
            };
        }

        if (!string.IsNullOrWhiteSpace(_vnpayHelper.Settings.TmnCode) &&
            (string.IsNullOrWhiteSpace(tmnCode) ||
             !string.Equals(tmnCode, _vnpayHelper.Settings.TmnCode.Trim(), StringComparison.Ordinal)))
        {
            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.InvalidSignature,
                IsSuccess = false,
                OrderCode = orderCode,
                RspCode = "97",
                Message = "Invalid merchant code"
            };
        }

        var order = await _db.SalesOrders
            .AsNoTracking()
            .Where(o => o.OrderCode == orderCode)
            .Select(o => new
            {
                o.Id,
                o.OrderCode,
                o.TotalAmount,
                o.PaymentMethod,
                o.PaymentStatus,
                o.OrderStatus,
                o.VoucherId
            })
            .FirstOrDefaultAsync(ct);

        if (order is null)
        {
            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.OrderNotFound,
                IsSuccess = false,
                OrderCode = orderCode,
                RspCode = "01",
                Message = "Order not found"
            };
        }

        if (order.PaymentMethod != PaymentMethod.VNPay)
        {
            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.InvalidParameters,
                IsSuccess = false,
                OrderCode = order.OrderCode,
                RspCode = "99",
                Message = "Order payment method mismatch"
            };
        }

        var expectedAmount = checked(decimal.ToInt64(decimal.Round(order.TotalAmount, 0, MidpointRounding.AwayFromZero)) * 100L);
        if (vnpAmount != expectedAmount)
        {
            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.InvalidAmount,
                IsSuccess = false,
                OrderCode = order.OrderCode,
                RspCode = "04",
                Message = "Invalid amount"
            };
        }

        var normalizedTxnNo = string.IsNullOrWhiteSpace(transactionNo)
            ? null
            : (transactionNo.Length > 100 ? transactionNo[..100] : transactionNo);
        var isPaymentSuccess = responseCode == "00" && transactionStatus == "00";
        var now = DateTime.UtcNow;

        if (isPaymentSuccess)
        {
            if (order.PaymentStatus == PaymentStatus.Paid)
            {
                return new VnpayCallbackResult
                {
                    Outcome = VnpayCallbackOutcome.AlreadyPaid,
                    IsSuccess = true,
                    OrderCode = order.OrderCode,
                    RspCode = "00",
                    Message = "Confirm Success"
                };
            }

            if (order.OrderStatus == OrderStatus.Cancelled)
            {
                return new VnpayCallbackResult
                {
                    Outcome = VnpayCallbackOutcome.OrderAlreadyCancelled,
                    IsSuccess = false,
                    OrderCode = order.OrderCode,
                    RspCode = "02",
                    Message = "Order already cancelled"
                };
            }

            var claimed = await _db.SalesOrders
                .Where(o => o.Id == order.Id
                            && o.PaymentStatus == PaymentStatus.Pending
                            && (o.OrderStatus == OrderStatus.Pending || o.OrderStatus == OrderStatus.Confirmed))
                .ExecuteUpdateAsync(
                    s => s
                        .SetProperty(o => o.PaymentStatus, PaymentStatus.Paid)
                        .SetProperty(o => o.PaidAt, now)
                        .SetProperty(o => o.PaymentExpiresAt, (DateTime?)null)
                        .SetProperty(o => o.PaymentTransactionRef, normalizedTxnNo)
                        .SetProperty(o => o.UpdatedAt, now),
                    ct);

            if (claimed > 0)
            {
                return new VnpayCallbackResult
                {
                    Outcome = VnpayCallbackOutcome.ConfirmedPaid,
                    IsSuccess = true,
                    OrderCode = order.OrderCode,
                    RspCode = "00",
                    Message = "Confirm Success"
                };
            }

            var refreshed = await _db.SalesOrders
                .AsNoTracking()
                .Where(o => o.Id == order.Id)
                .Select(o => new { o.PaymentStatus, o.OrderStatus })
                .FirstAsync(ct);

            if (refreshed.PaymentStatus == PaymentStatus.Paid)
            {
                return new VnpayCallbackResult
                {
                    Outcome = VnpayCallbackOutcome.AlreadyPaid,
                    IsSuccess = true,
                    OrderCode = order.OrderCode,
                    RspCode = "00",
                    Message = "Confirm Success"
                };
            }

            if (refreshed.OrderStatus == OrderStatus.Cancelled || refreshed.PaymentStatus == PaymentStatus.Failed)
            {
                return new VnpayCallbackResult
                {
                    Outcome = VnpayCallbackOutcome.OrderAlreadyCancelled,
                    IsSuccess = false,
                    OrderCode = order.OrderCode,
                    RspCode = "02",
                    Message = "Order already cancelled"
                };
            }

            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.OrderStateChanged,
                IsSuccess = false,
                OrderCode = order.OrderCode,
                RspCode = "02",
                Message = $"Order state changed ({refreshed.OrderStatus}/{refreshed.PaymentStatus})"
            };
        }

        // Failed / cancelled payment callback
        if (order.PaymentStatus == PaymentStatus.Paid)
        {
            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.AlreadyPaid,
                IsSuccess = false,
                OrderCode = order.OrderCode,
                RspCode = "02",
                Message = "Order already confirmed"
            };
        }

        if (order.OrderStatus == OrderStatus.Cancelled || order.PaymentStatus == PaymentStatus.Failed)
        {
            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.AlreadyFailedOrCancelled,
                IsSuccess = false,
                OrderCode = order.OrderCode,
                RspCode = "00",
                Message = "Confirm Success"
            };
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        var failClaimed = await _db.SalesOrders
            .Where(o => o.Id == order.Id
                        && o.PaymentStatus == PaymentStatus.Pending
                        && (o.OrderStatus == OrderStatus.Pending || o.OrderStatus == OrderStatus.Confirmed))
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(o => o.PaymentStatus, PaymentStatus.Failed)
                    .SetProperty(o => o.OrderStatus, OrderStatus.Cancelled)
                    .SetProperty(o => o.PaymentExpiresAt, (DateTime?)null)
                    .SetProperty(o => o.PaymentTransactionRef, normalizedTxnNo)
                    .SetProperty(o => o.CancelReason, "Thanh toán VNPay thất bại/bị hủy")
                    .SetProperty(o => o.UpdatedAt, now),
                ct);

        if (failClaimed == 0)
        {
            await tx.RollbackAsync(ct);

            var refreshed = await _db.SalesOrders
                .AsNoTracking()
                .Where(o => o.Id == order.Id)
                .Select(o => new { o.PaymentStatus, o.OrderStatus })
                .FirstAsync(ct);

            if (refreshed.PaymentStatus == PaymentStatus.Paid)
            {
                return new VnpayCallbackResult
                {
                    Outcome = VnpayCallbackOutcome.AlreadyPaid,
                    IsSuccess = false,
                    OrderCode = order.OrderCode,
                    RspCode = "02",
                    Message = "Order already confirmed"
                };
            }

            if (refreshed.OrderStatus == OrderStatus.Cancelled || refreshed.PaymentStatus == PaymentStatus.Failed)
            {
                return new VnpayCallbackResult
                {
                    Outcome = VnpayCallbackOutcome.AlreadyFailedOrCancelled,
                    IsSuccess = false,
                    OrderCode = order.OrderCode,
                    RspCode = "00",
                    Message = "Confirm Success"
                };
            }

            return new VnpayCallbackResult
            {
                Outcome = VnpayCallbackOutcome.OrderStateChanged,
                IsSuccess = false,
                OrderCode = order.OrderCode,
                RspCode = "02",
                Message = $"Order state changed ({refreshed.OrderStatus}/{refreshed.PaymentStatus})"
            };
        }

        await RestockAndReleaseVoucherAsync(order.Id, order.OrderCode, order.VoucherId, now, ct);
        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return new VnpayCallbackResult
        {
            Outcome = VnpayCallbackOutcome.FailedAndCancelled,
            IsSuccess = false,
            OrderCode = order.OrderCode,
            RspCode = "00",
            Message = "Confirm Success"
        };
    }

    private async Task<SalesOrder> LoadOrderWithAccessCheckAsync(
        string orderCode,
        int actorUserId,
        UserRole actorRole,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(orderCode))
        {
            throw new NotFoundException("Không tìm thấy đơn hàng.");
        }

        var normalizedCode = orderCode.Trim();
        var order = await _db.SalesOrders
            .AsNoTracking()
            .FirstOrDefaultAsync(o => o.OrderCode == normalizedCode, ct);

        if (order is null)
        {
            throw new NotFoundException($"Không tìm thấy đơn hàng '{normalizedCode}'.");
        }

        if (actorRole == UserRole.Customer && order.CustomerId != actorUserId)
        {
            throw new ForbiddenException("Bạn không có quyền truy cập thanh toán của đơn hàng này.");
        }

        if (actorRole is not (UserRole.Customer or UserRole.Admin or UserRole.Cashier))
        {
            throw new ForbiddenException("Bạn không có quyền truy cập thanh toán đơn hàng.");
        }

        return order;
    }

    private async Task RestockAndReleaseVoucherAsync(
        int orderId,
        string orderCode,
        int? voucherId,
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
                CreatedByUserId = null,
                Note = $"Hoàn kho do thanh toán VNPay thất bại {orderCode}",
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

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
}
