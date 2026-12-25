using System.Globalization;
using Microsoft.Extensions.Options;
using ShopGiaiKhat.Api.Common;
using ShopGiaiKhat.Api.Configurations;

namespace ShopGiaiKhat.Api.Helpers;

public sealed class VietQrHelper
{
    private readonly VietQrSettings _settings;

    public VietQrHelper(IOptions<VietQrSettings> options)
    {
        _settings = options.Value;
    }

    public VietQrSettings Settings => _settings;

    public string BuildQrUrl(string orderCode, decimal amount) =>
        BuildQrUrl(_settings, orderCode, amount);

    public static string BuildQrUrl(VietQrSettings settings, string orderCode, decimal amount)
    {
        ArgumentNullException.ThrowIfNull(settings);

        if (string.IsNullOrWhiteSpace(settings.BankId) || string.IsNullOrWhiteSpace(settings.AccountNo))
        {
            throw new BusinessRuleException("Cấu hình VietQR chưa đầy đủ (thiếu BankId hoặc AccountNo).");
        }

        if (string.IsNullOrWhiteSpace(orderCode))
        {
            throw new BusinessRuleException("Mã đơn hàng không hợp lệ để tạo mã VietQR.");
        }

        var bankId = Uri.EscapeDataString(settings.BankId.Trim());
        var accountNo = Uri.EscapeDataString(settings.AccountNo.Trim());
        var template = string.IsNullOrWhiteSpace(settings.Template)
            ? "compact2"
            : Uri.EscapeDataString(settings.Template.Trim());
        var amountInt = decimal.ToInt64(decimal.Round(amount, 0, MidpointRounding.AwayFromZero))
            .ToString(CultureInfo.InvariantCulture);
        var addInfo = Uri.EscapeDataString(orderCode.Trim());
        var accountName = Uri.EscapeDataString((settings.AccountName ?? string.Empty).Trim());

        return $"https://img.vietqr.io/image/{bankId}-{accountNo}-{template}.png?amount={amountInt}&addInfo={addInfo}&accountName={accountName}";
    }
}
