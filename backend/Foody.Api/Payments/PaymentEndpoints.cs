using System.Data;
using System.Globalization;
using System.Net;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;

namespace Foody;

public static class PaymentEndpoints
{
    private static readonly Regex AmountFormat = new(@"^[0-9]{1,8}\.[0-9]{2}$", RegexOptions.Compiled);

    public static void MapPaymentEndpoints(this WebApplication app)
    {
        app.MapPost("/api/orders/{id:guid}/payment", StartPayment)
            .RequireAuthorization()
            .RequireRateLimiting(RateLimits.Orders);

        app.MapGet("/pay/{id:guid}", OpenCheckout);

        app.MapPost("/api/payments/payhere/notify", PayHereNotify).DisableAntiforgery();
    }

    /// <summary>Creates a one-time checkout link for a card order.</summary>
    private static async Task<IResult> StartPayment(Guid id, JsonObject body, HttpContext ctx, FoodyDb db, PayHereGateway gateway, IConfiguration config)
    {
        if (!gateway.Ready)
        {
            throw new RuleException("Card checkout is temporarily unavailable.");
        }

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var accountId = Accounts.Id(ctx);
        var order = await db.Orders.SingleOrDefaultAsync(o => o.Id == id && o.AccountId == accountId);
        if (order is null)
        {
            return Results.NotFound();
        }
        if (order.Payment != "Card" || order.Status != OrderStatus.AwaitingPayment || order.PaymentDueAt <= DateTime.UtcNow)
        {
            throw new RuleException("This order is not awaiting card payment.");
        }

        var existing = await db.Payments.SingleOrDefaultAsync(p => p.OrderId == id);
        if (existing?.OpenedAt is not null)
        {
            throw new RuleException("A payment is already in progress. Check your order status before paying again.");
        }

        var brand = Json.S(body["brand"], "VISA");
        if (brand is not ("VISA" or "MASTER" or "AMEX"))
        {
            throw new RuleException("Choose Visa, Mastercard or Amex.");
        }

        var token = Accounts.RandomToken();
        var attempt = existing ?? new PaymentAttempt { OrderId = id, ExpiresAt = order.PaymentDueAt!.Value };
        attempt.TokenHash = Accounts.Hash(token);
        attempt.CardBrand = brand;
        if (existing is null)
        {
            db.Payments.Add(attempt);
        }

        await db.SaveChangesAsync();
        await tx.CommitAsync();

        return Results.Ok(new
        {
            checkoutUrl = $"{Accounts.BaseUrl(config)}/pay/{attempt.Id}?token={Uri.EscapeDataString(token)}",
            expiresAt = attempt.ExpiresAt,
        });
    }

    /// <summary>
    /// Serves a small page that posts the signed order to PayHere.
    /// The link works once; card details are only ever entered on PayHere.
    /// </summary>
    private static async Task<IResult> OpenCheckout(Guid id, string? token, HttpContext ctx, FoodyDb db, PayHereGateway gateway, IConfiguration config)
    {
        if (!gateway.Ready)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var attempt = await db.Payments.SingleOrDefaultAsync(p => p.Id == id);
        var linkValid = attempt is not null
            && token is not null
            && attempt.TokenHash == Accounts.Hash(token)
            && attempt.ExpiresAt > DateTime.UtcNow
            && attempt.OpenedAt is null;
        if (!linkValid)
        {
            return Results.Content("This payment link has expired or was already opened. Return to your order to check its status.", "text/plain", statusCode: 410);
        }

        var order = await db.Orders.SingleAsync(o => o.Id == attempt!.OrderId);
        if (order.Status != OrderStatus.AwaitingPayment || order.PaymentStatus == "Paid")
        {
            return Results.Conflict();
        }

        var customer = await db.Accounts.SingleAsync(a => a.Id == order.AccountId);
        attempt!.OpenedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await tx.CommitAsync();

        var root = Accounts.BaseUrl(config);
        var fields = new Dictionary<string, string>
        {
            ["merchant_id"] = gateway.MerchantId,
            ["return_url"] = $"{root}/?order={order.Id}",
            ["cancel_url"] = $"{root}/?order={order.Id}",
            ["notify_url"] = $"{root}/api/payments/payhere/notify",
            ["first_name"] = order.BillingFirstName,
            ["last_name"] = order.BillingLastName,
            ["email"] = customer.Email,
            ["phone"] = order.Phone,
            ["address"] = order.BillingAddress,
            ["city"] = order.BillingCity,
            ["country"] = "Sri Lanka",
            ["order_id"] = attempt.Id.ToString("N"),
            ["items"] = "FOODY order " + order.Number,
            ["currency"] = "LKR",
            ["amount"] = order.Total.ToString("0.00", CultureInfo.InvariantCulture),
            ["payment_method"] = attempt.CardBrand,
        };
        fields["hash"] = gateway.CheckoutHash(fields["order_id"], fields["amount"]);

        var nonce = Accounts.RandomToken();
        ctx.Response.Headers.CacheControl = "no-store";
        ctx.Response.Headers["Referrer-Policy"] = "origin";
        ctx.Response.Headers["Content-Security-Policy"] =
            $"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-{nonce}'; form-action {gateway.Action}; base-uri 'none'; frame-ancestors 'none'";

        var inputs = string.Concat(fields.Select(f =>
            $"<input type=\"hidden\" name=\"{WebUtility.HtmlEncode(f.Key)}\" value=\"{WebUtility.HtmlEncode(f.Value)}\">"));

        var html = $"""
            <!doctype html>
            <html>
            <head>
              <meta name="viewport" content="width=device-width,initial-scale=1">
              <title>Secure card checkout · FOODY</title>
            </head>
            <body style="font:18px system-ui;background:#faf9f4;padding:40px;color:#303d33">
              <h1>Secure card checkout</h1>
              <p>Continuing to PayHere. Your card details stay with the payment provider.</p>
              <form id="payment" method="post" action="{gateway.Action}">
                {inputs}
                <button style="padding:16px;border:0;border-radius:12px;background:#ed7853;color:white">Continue to PayHere</button>
              </form>
              <script nonce="{nonce}">document.getElementById('payment').submit();</script>
            </body>
            </html>
            """;
        return Results.Content(html, "text/html");
    }

    /// <summary>
    /// PayHere calls this after a payment. Only a correctly signed notification
    /// with the exact order amount can mark an order as paid.
    /// </summary>
    private static async Task<IResult> PayHereNotify(HttpRequest request, FoodyDb db, PayHereGateway gateway)
    {
        if (!gateway.Ready)
        {
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        if (!request.HasFormContentType)
        {
            return Results.BadRequest();
        }

        var form = await request.ReadFormAsync();
        string Field(string key) => form[key].ToString();

        var merchant = Field("merchant_id");
        var reference = Field("order_id");
        var amountText = Field("payhere_amount");
        var currency = Field("payhere_currency");
        var code = Field("status_code");
        var paymentId = Field("payment_id");

        var valid = gateway.Verify(merchant, reference, amountText, currency, code, Field("md5sig"))
            && Guid.TryParseExact(reference, "N", out _)
            && AmountFormat.IsMatch(amountText)
            && decimal.TryParse(amountText, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out _)
            && code is "2" or "0" or "-1" or "-2" or "-3";
        if (!valid)
        {
            return Results.BadRequest();
        }

        var attemptId = Guid.ParseExact(reference, "N");
        var amount = decimal.Parse(amountText, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture);

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var attempt = await db.Payments.SingleOrDefaultAsync(p => p.Id == attemptId);
        if (attempt is null)
        {
            return Results.NotFound();
        }

        var order = await db.Orders.SingleAsync(o => o.Id == attempt.OrderId);
        if (amount != order.Total || paymentId.Length is < 1 or > 100)
        {
            return Results.BadRequest();
        }
        if (attempt.ProviderPaymentId is not null && attempt.ProviderPaymentId != paymentId)
        {
            return Results.Conflict();
        }
        if (await db.Payments.AnyAsync(p => p.Id != attemptId && p.ProviderPaymentId == paymentId))
        {
            return Results.Conflict();
        }
        if ((attempt.Status == "Paid" && code != "-3") || attempt.Status == "Chargedback")
        {
            return Results.Ok(); // already handled
        }

        attempt.ProviderPaymentId = paymentId;
        order.UpdatedAt = DateTime.UtcNow;

        switch (code)
        {
            case "2": // success
                attempt.Status = "Paid";
                attempt.PaidAt = DateTime.UtcNow;
                order.PaidAt = DateTime.UtcNow;
                if (order.Status == OrderStatus.AwaitingPayment && order.Reserved)
                {
                    order.PaymentStatus = "Paid";
                    order.Status = OrderStatus.New;
                }
                else
                {
                    // Paid after the order expired: the owner must check it.
                    order.PaymentStatus = "PaidReview";
                    order.Status = OrderStatus.PaymentReview;
                }
                break;

            case "-3": // chargeback
                attempt.Status = "Chargedback";
                order.PaymentStatus = "Chargedback";
                if (order.Status is OrderStatus.AwaitingPayment or OrderStatus.New)
                {
                    await StockReservation.ReleaseAsync(order, db);
                    order.Status = OrderStatus.Cancelled;
                }
                break;

            case "-1" or "-2": // cancelled or failed
                if (attempt.Status == "Pending")
                {
                    attempt.Status = code == "-1" ? "Cancelled" : "Failed";
                    await StockReservation.ReleaseAsync(order, db);
                    order.Status = OrderStatus.Cancelled;
                    order.PaymentStatus = attempt.Status;
                }
                break;
        }

        db.Audit.Add(new SecurityAudit
        {
            AccountId = order.AccountId,
            Kind = "PayHereCallback:" + code,
            Reference = attempt.Id + ":" + paymentId,
        });
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok();
    }
}
