using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Configurations;
using ShopGiaiKhat.Api.Data.Entities;

namespace ShopGiaiKhat.Api.Helpers;

public sealed class VnpayHelper
{
    private const int HmacSha512HexLength = 128;
    private readonly VnpaySettings _settings;

    public VnpayHelper(IOptions<VnpaySettings> options)
    {
        _settings = options.Value;
    }

    public VnpaySettings Settings => _settings;

    public string CreatePaymentUrl(SalesOrder order, string clientIp, DateTime? nowUtc = null)
    {
        ArgumentNullException.ThrowIfNull(order);

        if (string.IsNullOrWhiteSpace(_settings.TmnCode) ||
            string.IsNullOrWhiteSpace(_settings.HashSecret) ||
            string.IsNullOrWhiteSpace(_settings.BaseUrl) ||
            string.IsNullOrWhiteSpace(_settings.ReturnUrl))
        {
            throw new BusinessRuleException("Cấu hình VNPay chưa đầy đủ.");
        }

        var utcNow = NormalizeUtc(nowUtc ?? DateTime.UtcNow);
        var vietnamNow = utcNow.AddHours(7);
        var amountMinor = checked(decimal.ToInt64(decimal.Round(order.TotalAmount, 0, MidpointRounding.AwayFromZero)) * 100L);
        var safeIp = string.IsNullOrWhiteSpace(clientIp) ? "127.0.0.1" : clientIp.Trim();

        var parameters = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["vnp_Version"] = "2.1.0",
            ["vnp_Command"] = "pay",
            ["vnp_TmnCode"] = _settings.TmnCode.Trim(),
            ["vnp_Amount"] = amountMinor.ToString(CultureInfo.InvariantCulture),
            ["vnp_CreateDate"] = vietnamNow.ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture),
            ["vnp_CurrCode"] = "VND",
            ["vnp_IpAddr"] = safeIp,
            ["vnp_Locale"] = "vn",
            ["vnp_OrderInfo"] = $"Thanh toan don hang {order.OrderCode}",
            ["vnp_OrderType"] = "other",
            ["vnp_ReturnUrl"] = _settings.ReturnUrl.Trim(),
            ["vnp_TxnRef"] = order.OrderCode
        };

        if (order.PaymentExpiresAt.HasValue)
        {
            var expireVn = NormalizeUtc(order.PaymentExpiresAt.Value).AddHours(7);
            parameters["vnp_ExpireDate"] = expireVn.ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture);
        }

        var queryString = BuildCanonicalQuery(parameters);
        var secureHash = ComputeHmacSha512Hex(queryString);
        var separator = _settings.BaseUrl.Contains('?') ? "&" : "?";

        return $"{_settings.BaseUrl.Trim()}{separator}{queryString}&vnp_SecureHash={secureHash}";
    }

    public string BuildSignedCallbackQuery(
        string orderCode,
        decimal amount,
        string responseCode,
        string transactionStatus,
        string transactionNo,
        DateTime? payDateUtc = null)
    {
        if (string.IsNullOrWhiteSpace(_settings.HashSecret))
        {
            throw new BusinessRuleException("Cấu hình VNPay HashSecret chưa được thiết lập.");
        }

        var vietnamPayDate = NormalizeUtc(payDateUtc ?? DateTime.UtcNow).AddHours(7);
        var amountMinor = checked(decimal.ToInt64(decimal.Round(amount, 0, MidpointRounding.AwayFromZero)) * 100L);

        var parameters = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["vnp_Amount"] = amountMinor.ToString(CultureInfo.InvariantCulture),
            ["vnp_OrderInfo"] = $"Thanh toan don hang {orderCode}",
            ["vnp_PayDate"] = vietnamPayDate.ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture),
            ["vnp_ResponseCode"] = responseCode,
            ["vnp_TmnCode"] = string.IsNullOrWhiteSpace(_settings.TmnCode) ? "MOCK" : _settings.TmnCode.Trim(),
            ["vnp_TransactionNo"] = transactionNo,
            ["vnp_TransactionStatus"] = transactionStatus,
            ["vnp_TxnRef"] = orderCode
        };

        var queryString = BuildCanonicalQuery(parameters);
        var secureHash = ComputeHmacSha512Hex(queryString);
        return $"{queryString}&vnp_SecureHash={secureHash}";
    }

    public bool VerifySignature(IQueryCollection query)
    {
        if (query is null || query.Count == 0 || string.IsNullOrWhiteSpace(_settings.HashSecret))
        {
            return false;
        }

        string? secureHash = null;
        var parameters = new SortedDictionary<string, string>(StringComparer.Ordinal);

        foreach (var kv in query)
        {
            // Reject duplicate query keys to prevent HTTP parameter pollution.
            if (kv.Value.Count != 1)
            {
                return false;
            }

            var value = kv.Value[0];
            if (string.IsNullOrEmpty(kv.Key))
            {
                continue;
            }

            if (kv.Key.Equals("vnp_SecureHash", StringComparison.OrdinalIgnoreCase))
            {
                secureHash = value;
                continue;
            }

            if (kv.Key.Equals("vnp_SecureHashType", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (!string.IsNullOrEmpty(value))
            {
                parameters[kv.Key] = value;
            }
        }

        return VerifyCanonical(parameters, secureHash);
    }

    public string ComputeHmacSha512Hex(string data)
    {
        var keyBytes = Encoding.UTF8.GetBytes(_settings.HashSecret.Trim());
        var dataBytes = Encoding.UTF8.GetBytes(data);
        var hashBytes = HMACSHA512.HashData(keyBytes, dataBytes);
        return Convert.ToHexString(hashBytes);
    }

    private bool VerifyCanonical(SortedDictionary<string, string> parameters, string? providedHexHash)
    {
        if (parameters.Count == 0 ||
            string.IsNullOrWhiteSpace(providedHexHash) ||
            providedHexHash.Trim().Length != HmacSha512HexLength)
        {
            return false;
        }

        byte[] providedHashBytes;
        try
        {
            providedHashBytes = Convert.FromHexString(providedHexHash.Trim());
        }
        catch (FormatException)
        {
            return false;
        }

        var canonical = BuildCanonicalQuery(parameters);
        var keyBytes = Encoding.UTF8.GetBytes(_settings.HashSecret.Trim());
        var dataBytes = Encoding.UTF8.GetBytes(canonical);
        var expectedHashBytes = HMACSHA512.HashData(keyBytes, dataBytes);

        return CryptographicOperations.FixedTimeEquals(expectedHashBytes, providedHashBytes);
    }

    private static string BuildCanonicalQuery(SortedDictionary<string, string> parameters)
    {
        var sb = new StringBuilder();
        var first = true;

        foreach (var kv in parameters)
        {
            if (string.IsNullOrEmpty(kv.Value))
            {
                continue;
            }

            if (!first)
            {
                sb.Append('&');
            }

            sb.Append(WebUtility.UrlEncode(kv.Key));
            sb.Append('=');
            sb.Append(WebUtility.UrlEncode(kv.Value));
            first = false;
        }

        return sb.ToString();
    }

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
}
