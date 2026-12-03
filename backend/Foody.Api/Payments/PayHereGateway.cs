using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Foody;

/// <summary>One attempt to pay an order by card through PayHere.</summary>
public sealed class PaymentAttempt
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public string TokenHash { get; set; } = "";
    public string Status { get; set; } = "Pending";
    public string? ProviderPaymentId { get; set; }
    public string CardBrand { get; set; } = "VISA";
    public DateTime ExpiresAt { get; set; }
    public DateTime? OpenedAt { get; set; }
    public DateTime? PaidAt { get; set; }
}

/// <summary>PayHere checkout settings and signature checks.</summary>
public sealed class PayHereGateway(IConfiguration config)
{
    private static readonly Regex Md5Format = new("^[a-fA-F0-9]{32}$", RegexOptions.Compiled);

    public string MerchantId => config["PayHere:MerchantId"] ?? "";

    private string Secret => config["PayHere:MerchantSecret"] ?? "";

    public bool Sandbox => config.GetValue("PayHere:Sandbox", false);

    /// <summary>Card checkout needs merchant details and a public HTTPS address for callbacks.</summary>
    public bool Ready =>
        config.GetValue("PayHere:Enabled", false)
        && MerchantId != ""
        && Secret != ""
        && Uri.TryCreate(config["Public:Url"], UriKind.Absolute, out var uri)
        && uri.Scheme == "https";

    public string Action => Sandbox
        ? "https://sandbox.payhere.lk/pay/checkout"
        : "https://www.payhere.lk/pay/checkout";

    // MD5 here is required by the PayHere protocol. It is not used for passwords.
    private static string Md5(string value) =>
        Convert.ToHexString(MD5.HashData(Encoding.UTF8.GetBytes(value)));

    public string CheckoutHash(string orderId, string amount) =>
        Md5(MerchantId + orderId + amount + "LKR" + Md5(Secret));

    /// <summary>Checks that a payment notification really came from PayHere.</summary>
    public bool Verify(string merchant, string orderId, string amount, string currency, string statusCode, string signature)
    {
        if (merchant != MerchantId || currency != "LKR" || !Md5Format.IsMatch(signature))
        {
            return false;
        }

        var expected = Md5(merchant + orderId + amount + currency + statusCode + Md5(Secret));
        return CryptographicOperations.FixedTimeEquals(Convert.FromHexString(signature), Convert.FromHexString(expected));
    }
}
