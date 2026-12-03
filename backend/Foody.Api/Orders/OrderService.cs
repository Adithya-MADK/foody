using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;

namespace Foody;

/// <summary>
/// Places customer orders: validates the input, prices every line on the server
/// and reserves the ingredients in one serializable transaction, so two customers
/// can never buy the same last portion.
/// </summary>
public sealed class OrderService(FoodyDb db, Pricing pricing, PayHereGateway gateway)
{
    private static readonly Regex SriLankanMobile = new(@"^(?:\+94|0)7[0-9]{8}$", RegexOptions.Compiled);
    private static readonly Regex TableNumber = new("^[1-9][0-9]?$", RegexOptions.Compiled);

    public async Task<IResult> PlaceOrderAsync(OrderInput input, Guid customerId)
    {
        if (input.ClientRequestId == Guid.Empty)
        {
            throw new RuleException("A request ID is required.");
        }

        // Idempotency: the app sends the same request ID if it retries, so a
        // network retry returns the first order instead of creating a second one.
        var fingerprint = Fingerprint(customerId, input);
        var existing = await db.Orders.AsNoTracking().SingleOrDefaultAsync(o => o.ClientRequestId == input.ClientRequestId);
        if (existing is not null)
        {
            return existing.AccountId == customerId && existing.Fingerprint == fingerprint
                ? Results.Ok(OrderViews.Ticket(existing))
                : Results.Conflict(new { error = "This request ID was already used with different details." });
        }

        ValidateInput(input);

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        var customer = await db.Accounts.SingleOrDefaultAsync(a => a.Id == customerId && !a.Deleted && a.Verified);
        if (customer is null)
        {
            return Results.Unauthorized();
        }
        if (customer.IsSuspended)
        {
            throw new RuleException(Moderation.SuspensionMessage(customer));
        }

        var shop = await db.Settings.SingleAsync();
        if (!shop.Open || !shop.LocationConfigured)
        {
            throw new RuleException("The kitchen is currently paused.");
        }
        if (input.Channel == "Delivery")
        {
            ValidateDeliveryAddress(input, shop);
        }

        var (lines, subtotal, required) = await PriceLinesAsync(input.Items, shop);
        await ReserveStockAsync(required);

        var isCard = input.Payment == "Card";
        var order = new FoodOrder
        {
            AccountId = customerId,
            ClientRequestId = input.ClientRequestId,
            Fingerprint = fingerprint,
            Customer = input.Name.Trim(),
            Phone = input.Phone,
            Channel = input.Channel,
            Table = input.Table ?? "",
            Address = input.Address ?? "",
            Latitude = input.Latitude,
            Longitude = input.Longitude,
            Payment = input.Payment,
            Status = isCard ? OrderStatus.AwaitingPayment : OrderStatus.New,
            PaymentDueAt = isCard ? DateTime.UtcNow.AddMinutes(15) : null,
            BillingFirstName = input.BillingFirstName ?? "",
            BillingLastName = input.BillingLastName ?? "",
            BillingAddress = input.BillingAddress ?? "",
            BillingCity = input.BillingCity ?? "",
            Subtotal = subtotal,
            DeliveryFee = input.Channel == "Delivery" ? shop.DeliveryFee : 0,
            Items = lines.ToJsonString(),
            Reservation = JsonSerializer.Serialize(required),
        };
        order.Total = order.Subtotal + order.DeliveryFee;
        order.Number = "F" + DateTime.UtcNow.ToString("yyMMdd") + order.Id.ToString("N")[..6].ToUpperInvariant();

        db.Orders.Add(order);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(OrderViews.Ticket(order));
    }

    private void ValidateInput(OrderInput input)
    {
        var phone = Regex.Replace(input.Phone ?? "", "[ -]", "");
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Length > 80 || !SriLankanMobile.IsMatch(phone))
        {
            throw new RuleException("Enter your name and a valid Sri Lankan mobile number.");
        }
        if (input.Channel is not ("Dine-in" or "Takeaway" or "Delivery"))
        {
            throw new RuleException("Choose dine-in, takeaway or delivery.");
        }
        if (input.Payment is not ("Cash" or "Card"))
        {
            throw new RuleException("Choose card or cash.");
        }
        if (input.Payment == "Card")
        {
            if (!gateway.Ready)
            {
                throw new RuleException("Card checkout is temporarily unavailable.");
            }

            var billingOk = IsFilled(input.BillingFirstName, 60)
                && IsFilled(input.BillingLastName, 60)
                && IsFilled(input.BillingAddress, 400)
                && IsFilled(input.BillingCity, 80);
            if (!billingOk)
            {
                throw new RuleException("Enter your billing name, address and city for secure card checkout.");
            }
        }
        if (input.Channel == "Dine-in" && !TableNumber.IsMatch(input.Table ?? ""))
        {
            throw new RuleException("Enter a table number from 1 to 99.");
        }
        if (input.Items is null || input.Items.Count is < 1 or > 30)
        {
            throw new RuleException("Choose 1–30 meal lines.");
        }
    }

    private static void ValidateDeliveryAddress(OrderInput input, ShopSettings shop)
    {
        var valid = !string.IsNullOrWhiteSpace(input.Address)
            && input.Address.Length <= 400
            && input.Latitude is double lat && double.IsFinite(lat) && Math.Abs(lat) <= 90
            && input.Longitude is double lng && double.IsFinite(lng) && Math.Abs(lng) <= 180
            && Pricing.Distance(lat, lng, shop) <= shop.RadiusKm;
        if (!valid)
        {
            throw new RuleException("Choose a delivery address and pin within the restaurant's delivery radius.");
        }
    }

    /// <summary>Prices each cart line and adds up the ingredients the whole order needs.</summary>
    private async Task<(JsonArray Lines, decimal Subtotal, Dictionary<string, decimal> Required)> PriceLinesAsync(List<CartInput> items, ShopSettings shop)
    {
        var lines = new JsonArray();
        var required = new Dictionary<string, decimal>();
        decimal subtotal = 0;
        var curryAvailability = JsonNode.Parse(shop.CurryAvailability)!.AsObject();

        foreach (var item in items)
        {
            if (item.Qty is < 1 or > 20)
            {
                throw new RuleException("Choose 1–20 of each meal.");
            }

            var entry = await db.Menu.FindAsync(item.MenuId) ?? throw new RuleException("A selected meal is unavailable.");
            var food = JsonNode.Parse(entry.Data)!.AsObject();
            if (!Json.B(food["enabled"], true))
            {
                throw new RuleException("A selected meal is sold out.");
            }
            if (item.MenuId == "rice")
            {
                CheckCurriesAvailable(item.Config, curryAvailability);
            }

            var quote = pricing.Quote(food, item.Config);
            subtotal += quote.Price * item.Qty;
            foreach (var (ingredient, amount) in quote.Recipe)
            {
                required[ingredient] = required.GetValueOrDefault(ingredient) + amount * item.Qty;
            }

            lines.Add(new JsonObject
            {
                ["menuId"] = item.MenuId,
                ["name"] = Json.S(food["name"]),
                ["size"] = Json.S(item.Config["size"]),
                ["qty"] = item.Qty,
                ["unitPrice"] = quote.Price,
                ["config"] = item.Config.DeepClone(),
                ["recipe"] = JsonSerializer.SerializeToNode(quote.Recipe),
            });
        }

        return (lines, subtotal, required);
    }

    private static void CheckCurriesAvailable(JsonObject config, JsonObject availability)
    {
        var curries = Json.A(config["curries"]).Select(n => Json.S(n));
        var extraSides = Json.O(config["sideExtras"]).Where(s => Json.D(s.Value) > 0).Select(s => s.Key);

        if (curries.Concat(extraSides).Any(id => availability[id] is null || !Json.B(availability[id])))
        {
            throw new RuleException("A selected curry is unavailable today.");
        }
    }

    private async Task ReserveStockAsync(Dictionary<string, decimal> required)
    {
        var ingredients = await db.Stock.Where(s => required.Keys.Contains(s.Id)).ToListAsync();

        foreach (var (ingredientId, amount) in required)
        {
            var stock = ingredients.SingleOrDefault(s => s.Id == ingredientId);
            if (stock is null || stock.Expires < Pricing.Today || stock.Qty < amount)
            {
                throw new RuleException((stock?.Name ?? "An ingredient") + " is unavailable in that quantity.");
            }

            stock.Qty -= amount;
            db.Movements.Add(new StockMovement
            {
                IngredientId = ingredientId,
                Kind = "Reserve",
                Qty = -amount,
                Note = "Customer order",
            });
        }
    }

    private static string Fingerprint(Guid customerId, OrderInput input)
    {
        var serialized = JsonSerializer.Serialize(new { customerId, input });
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(serialized)));
    }

    private static bool IsFilled(string? value, int maxLength) =>
        !string.IsNullOrWhiteSpace(value) && value.Length <= maxLength;
}
