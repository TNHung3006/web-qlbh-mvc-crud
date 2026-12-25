namespace ShopGiaiKhat.Api.Configurations;

public sealed class VietQrSettings
{
    public const string SectionName = "VietQr";

    public string BankId { get; set; } = string.Empty;
    public string AccountNo { get; set; } = string.Empty;
    public string AccountName { get; set; } = string.Empty;
    public string Template { get; set; } = "compact2";
}

public sealed class VnpaySettings
{
    public const string SectionName = "Vnpay";

    public bool Enabled { get; set; }
    public bool UseMockGateway { get; set; }
    public string TmnCode { get; set; } = string.Empty;
    public string HashSecret { get; set; } = string.Empty;
    public string BaseUrl { get; set; } = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
    public string ReturnUrl { get; set; } = string.Empty;
    public string FrontendReturnUrl { get; set; } = "/orders";
}
