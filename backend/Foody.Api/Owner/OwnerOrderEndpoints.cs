using System.Data;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;

namespace Foody;

/// <summary>Owner dashboard: the kitchen state and moving orders through their statuses.</summary>
public static class OwnerOrderEndpoints
{
    public static RouteGroupBuilder MapOwnerOrderEndpoints(this RouteGroupBuilder owner)
    {
        owner.MapGet("/state", GetState);
        owner.MapPost("/orders/{id:guid}/status", ChangeStatus);
        owner.MapPost("/orders/{id:guid}/paid", MarkCashPaid);
        owner.MapPost("/orders/{id:guid}/refund-record", RecordRefund);
        return owner;
    }

    /// <summary>Everything the owner dashboard needs in one call.</summary>
    private static async Task<IResult> GetState(FoodyDb db)
    {
        var menu = await db.Menu.AsNoTracking().ToListAsync();
        var stock = await db.Stock.AsNoTracking().OrderBy(s => s.Name).ToListAsync();

        // All active orders, plus the 100 newest finished ones.
        var newest = db.Orders.OrderByDescending(o => o.CreatedAt).Take(100).Select(o => o.Id);
        var orders = await db.Orders.AsNoTracking()
            .Where(o => (o.Status != OrderStatus.Completed && o.Status != OrderStatus.Cancelled) || newest.Contains(o.Id))
            .OrderByDescending(o => o.CreatedAt)
            .ToListAsync();

        var movements = await db.Movements.AsNoTracking().OrderByDescending(m => m.CreatedAt).Take(40).ToListAsync();

        return Results.Ok(new
        {
            menu = menu.Select(m => JsonNode.Parse(m.Data)),
            stock,
            orders = orders.Select(OrderViews.Ticket),
            settings = await db.Settings.SingleAsync(),
            movements,
        });
    }

    private static async Task<IResult> ChangeStatus(Guid id, JsonObject body, FoodyDb db)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await db.Orders.FindAsync(id);
        if (order is null)
        {
            return Results.NotFound();
        }
        var next = Json.S(body["status"]);

        // An unpaid card order can still be cancelled, but not cooked.
        if (order.Payment == "Card" && order.PaymentStatus != "Paid" && next != OrderStatus.Cancelled)
        {
            throw new RuleException("Card payment must be verified before kitchen preparation.");
        }
        if (!AllowedNextStatuses(order).Contains(next))
        {
            throw new RuleException("That order transition is unavailable.");
        }
        if (next == OrderStatus.Completed && order.PaymentStatus != "Paid")
        {
            throw new RuleException("Record payment received before completing the order.");
        }
        if (next == OrderStatus.Cancelled)
        {
            if (order.PaymentStatus == "Paid")
            {
                throw new RuleException("Paid orders require a real refund workflow; this service does not process gateway refunds.");
            }
            await StockReservation.ReleaseAsync(order, db);
        }

        order.Status = next;
        order.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(OrderViews.Ticket(order));
    }

    /// <summary>The order workflow: New → Preparing → Ready → (Out for delivery) → Completed.</summary>
    private static string[] AllowedNextStatuses(FoodOrder order) => order.Status switch
    {
        OrderStatus.AwaitingPayment => [OrderStatus.Cancelled],
        OrderStatus.New => [OrderStatus.Preparing, OrderStatus.Cancelled],
        OrderStatus.Preparing => [OrderStatus.Ready, OrderStatus.Cancelled],
        OrderStatus.Ready when order.Channel == "Delivery" => [OrderStatus.OutForDelivery, OrderStatus.Cancelled],
        OrderStatus.Ready => [OrderStatus.Completed, OrderStatus.Cancelled],
        OrderStatus.OutForDelivery => [OrderStatus.Completed, OrderStatus.Cancelled],
        _ => [],
    };

    private static async Task<IResult> MarkCashPaid(Guid id, HttpContext ctx, FoodyDb db)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await db.Orders.FindAsync(id);
        if (order is null)
        {
            return Results.NotFound();
        }
        if (order.Status == OrderStatus.Cancelled || order.Payment != "Cash")
        {
            throw new RuleException("Only active cash orders can be marked paid manually.");
        }
        if (order.PaymentStatus == "Paid")
        {
            return Results.Ok(OrderViews.Ticket(order));
        }

        order.PaymentStatus = "Paid";
        order.PaidAt = DateTime.UtcNow;
        order.UpdatedAt = DateTime.UtcNow;
        db.Audit.Add(new SecurityAudit { AccountId = Accounts.Id(ctx), Kind = "CashPaymentConfirmed", Reference = order.Number });

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(OrderViews.Ticket(order));
    }

    /// <summary>
    /// Records a refund that was already made through PayHere or in cash.
    /// FOODY does not send refunds itself.
    /// </summary>
    private static async Task<IResult> RecordRefund(Guid id, JsonObject body, HttpContext ctx, FoodyDb db)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var order = await db.Orders.FindAsync(id);
        if (order is null)
        {
            return Results.NotFound();
        }
        if (order.PaymentStatus is not ("Paid" or "PaidReview"))
        {
            throw new RuleException("This order has no refundable recorded payment.");
        }

        var reference = Json.S(body["reference"]).Trim();
        if (reference.Length is < 3 or > 120)
        {
            throw new RuleException("Enter the confirmed provider refund or cash receipt reference.");
        }

        await StockReservation.ReleaseAsync(order, db);
        order.Refund = order.Subtotal;
        order.PaymentStatus = "Refunded";
        order.Status = OrderStatus.Cancelled;
        order.UpdatedAt = DateTime.UtcNow;
        db.Audit.Add(new SecurityAudit
        {
            AccountId = Accounts.Id(ctx),
            Kind = "ConfirmedRefundRecorded",
            Reference = order.Number + ":" + reference,
        });

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(OrderViews.Ticket(order));
    }
}
