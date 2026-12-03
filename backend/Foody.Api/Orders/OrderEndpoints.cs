using System.Data;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;

namespace Foody;

public static class OrderEndpoints
{
    public static void MapOrderEndpoints(this WebApplication app)
    {
        app.MapGet("/api/health", () => new { status = "ok", service = "FOODY API", database = "PostgreSQL" });
        app.MapGet("/api/menu", GetMenu);

        app.MapPost("/api/orders", PlaceOrder)
            .RequireAuthorization()
            .RequireRateLimiting(RateLimits.Orders);
        app.MapGet("/api/orders/{id:guid}", GetOrder).RequireAuthorization();
        app.MapPost("/api/orders/{id:guid}/cancel", CancelOrder).RequireAuthorization();
    }

    /// <summary>The public menu. Each meal says whether there is enough stock to order it now.</summary>
    private static async Task<IResult> GetMenu(FoodyDb db, Pricing pricing, PayHereGateway gateway)
    {
        var shop = await db.Settings.SingleAsync();
        var stock = await db.Stock.AsNoTracking().ToListAsync();
        var entries = await db.Menu.AsNoTracking().ToListAsync();

        var menu = entries.Select(entry =>
        {
            var food = JsonNode.Parse(entry.Data)!.AsObject();
            food["available"] = IsAvailable(food, stock, pricing);
            return food;
        }).ToList();

        return Results.Ok(new
        {
            menu,
            stock = stock.Select(s => new { s.Id, s.Name, s.Unit, s.Qty, s.Expires }),
            mains = pricing.Root["mains"],
            curries = pricing.Root["curries"],
            extras = pricing.Root["extras"],
            variants = pricing.Root["variants"],
            sprites = pricing.Root["sprites"],
            settings = new
            {
                shop.Name,
                shop.Address,
                shop.Open,
                shop.LocationConfigured,
                shop.Latitude,
                shop.Longitude,
                deliveryRadiusKm = shop.RadiusKm,
                shop.DeliveryFee,
                onlinePayments = gateway.Ready,
                cardProvider = "PayHere",
            },
            curryAvailability = JsonNode.Parse(shop.CurryAvailability),
        });
    }

    private static bool IsAvailable(JsonObject food, List<Ingredient> stock, Pricing pricing)
    {
        if (!Json.B(food["enabled"], true))
        {
            return false;
        }

        try
        {
            var quote = pricing.Quote(food, pricing.Default(food));
            return quote.Recipe.All(need => stock.Any(s =>
                s.Id == need.Key && s.Qty >= need.Value && s.Expires >= Pricing.Today));
        }
        catch (Exception)
        {
            // A meal the owner configured badly is shown as unavailable, not as an error.
            return false;
        }
    }

    private static Task<IResult> PlaceOrder(OrderInput input, HttpContext ctx, OrderService orders) =>
        orders.PlaceOrderAsync(input, Accounts.Id(ctx));

    private static async Task<IResult> GetOrder(Guid id, HttpContext ctx, FoodyDb db)
    {
        var order = await db.Orders.AsNoTracking().SingleOrDefaultAsync(o => o.Id == id);
        if (order is null || (!ctx.User.IsInRole(Roles.Owner) && order.AccountId != Accounts.Id(ctx)))
        {
            return Results.NotFound();
        }

        var review = await db.Reviews.AsNoTracking().SingleOrDefaultAsync(r => r.OrderId == id);
        return Results.Ok(OrderViews.Ticket(order, review));
    }

    /// <summary>A customer can cancel only before the kitchen starts and before paying.</summary>
    private static async Task<IResult> CancelOrder(Guid id, HttpContext ctx, FoodyDb db)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var accountId = Accounts.Id(ctx);
        var order = await db.Orders.SingleOrDefaultAsync(o => o.Id == id && o.AccountId == accountId);
        if (order is null)
        {
            return Results.NotFound();
        }
        if (order.Status is not (OrderStatus.New or OrderStatus.AwaitingPayment) || order.PaymentStatus == "Paid")
        {
            throw new RuleException("Please contact the restaurant about cancelling this order.");
        }

        await StockReservation.ReleaseAsync(order, db);
        order.Status = OrderStatus.Cancelled;
        order.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(OrderViews.Ticket(order));
    }
}
