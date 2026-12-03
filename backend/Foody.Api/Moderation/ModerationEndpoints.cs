using System.Data;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;

namespace Foody;

public static class Moderation
{
    public static async Task<bool> IsEmailBlockedAsync(string email, FoodyDb db)
    {
        var hash = Accounts.Hash(email);
        return await db.BlockedEmails.AnyAsync(b => b.EmailHash == hash);
    }

    public static string SuspensionMessage(CustomerAccount account)
    {
        var until = account.SuspendedUntil!.Value.Add(TimeSpan.FromHours(5.5)).ToString("d MMM yyyy, h:mm tt");
        var reason = string.IsNullOrWhiteSpace(account.SuspensionReason) ? "" : $" Reason: {account.SuspensionReason}";
        return $"Your account is suspended until {until} (Sri Lanka time).{reason} Contact the restaurant if you think this is a mistake.";
    }
}

/// <summary>
/// Lets the owner report a problem customer and take action:
/// a warning, a temporary suspension, or a permanent ban that closes the account.
/// </summary>
public static class ModerationEndpoints
{
    private const int MaxSuspensionDays = 90;

    public static RouteGroupBuilder MapModerationEndpoints(this RouteGroupBuilder owner)
    {
        owner.MapGet("/customers", ListCustomers);
        owner.MapGet("/customers/{id:guid}/reports", CustomerReports);
        owner.MapPost("/customers/{id:guid}/report", ReportCustomer);
        owner.MapPost("/customers/{id:guid}/lift", LiftSuspension);
        return owner;
    }

    private static async Task<IResult> ListCustomers(FoodyDb db, string? search)
    {
        var query = db.Accounts.AsNoTracking().Where(a => a.Role == Roles.Customer && !a.Deleted);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(a => a.Name.ToLower().Contains(term) || a.Email.Contains(term) || a.Phone.Contains(term));
        }

        var customers = await query
            .OrderByDescending(a => a.CreatedAt)
            .Take(200)
            .Select(a => new
            {
                a.Id,
                a.Name,
                a.Email,
                a.Phone,
                a.Verified,
                a.CreatedAt,
                a.SuspendedUntil,
                a.SuspensionReason,
                orders = db.Orders.Count(o => o.AccountId == a.Id),
                cancelledOrders = db.Orders.Count(o => o.AccountId == a.Id && o.Status == OrderStatus.Cancelled),
                reports = db.CustomerReports.Count(r => r.AccountId == a.Id),
            })
            .ToListAsync();

        var now = DateTime.UtcNow;
        return Results.Ok(new
        {
            customers = customers.Select(c => new
            {
                c.Id,
                c.Name,
                c.Email,
                c.Phone,
                c.Verified,
                c.CreatedAt,
                c.orders,
                c.cancelledOrders,
                c.reports,
                suspended = c.SuspendedUntil > now,
                suspendedUntil = c.SuspendedUntil > now ? c.SuspendedUntil : null,
                suspensionReason = c.SuspendedUntil > now ? c.SuspensionReason : "",
            }),
        });
    }

    private static async Task<IResult> CustomerReports(Guid id, FoodyDb db)
    {
        var reports = await db.CustomerReports.AsNoTracking()
            .Where(r => r.AccountId == id)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync();
        return Results.Ok(new { reports });
    }

    internal static async Task<IResult> ReportCustomer(Guid id, JsonObject body, HttpContext ctx, FoodyDb db)
    {
        var action = Json.S(body["action"]);
        if (action is not (ModerationAction.Warning or ModerationAction.Suspend or ModerationAction.Ban))
        {
            throw new RuleException("Choose warning, suspend or ban.");
        }

        var reason = Json.S(body["reason"]).Trim();
        if (reason.Length is < 5 or > 300)
        {
            throw new RuleException("Describe what happened in 5–300 characters.");
        }

        int? days = null;
        if (action == ModerationAction.Suspend)
        {
            var value = Json.D(body["days"]);
            if (value is < 1 or > MaxSuspensionDays || value != decimal.Truncate(value))
            {
                throw new RuleException($"Choose a suspension of 1 to {MaxSuspensionDays} days.");
            }
            days = (int)value;
        }

        Guid? orderId = Guid.TryParse(Json.S(body["orderId"]), out var parsed) ? parsed : null;

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var customer = await db.Accounts.SingleOrDefaultAsync(a => a.Id == id && !a.Deleted);
        if (customer is null)
        {
            return Results.NotFound();
        }
        if (customer.Role != Roles.Customer)
        {
            throw new RuleException("Only customer accounts can be reported.");
        }
        if (orderId is not null && !await db.Orders.AnyAsync(o => o.Id == orderId && o.AccountId == id))
        {
            throw new RuleException("That order does not belong to this customer.");
        }

        var ownerId = Accounts.Id(ctx);
        switch (action)
        {
            case ModerationAction.Suspend:
                customer.SuspendedUntil = DateTime.UtcNow.AddDays(days!.Value);
                customer.SuspensionReason = reason;
                await Accounts.RevokeSessionsAsync(customer.Id, db);
                break;

            case ModerationAction.Ban:
                var hasActiveOrders = await db.Orders.AnyAsync(o =>
                    o.AccountId == id && o.Status != OrderStatus.Completed && o.Status != OrderStatus.Cancelled);
                if (hasActiveOrders)
                {
                    throw new RuleException("Complete or cancel this customer's active orders before banning them.");
                }

                var emailHash = Accounts.Hash(customer.Email);
                if (!await db.BlockedEmails.AnyAsync(b => b.EmailHash == emailHash))
                {
                    db.BlockedEmails.Add(new BlockedEmail { EmailHash = emailHash });
                }
                customer.Banned = true;
                await Accounts.AnonymizeAsync(customer, db);
                break;
        }

        db.CustomerReports.Add(new CustomerReport
        {
            AccountId = id,
            ReportedBy = ownerId,
            OrderId = orderId,
            Reason = reason,
            Action = action,
            Days = days,
        });
        db.Audit.Add(new SecurityAudit { AccountId = ownerId, Kind = "Customer" + action, Reference = id.ToString() });

        await db.SaveChangesAsync();
        await tx.CommitAsync();

        var message = action switch
        {
            ModerationAction.Suspend => $"Customer suspended for {days} day(s).",
            ModerationAction.Ban => "Customer banned. The account was closed and the email can't register again.",
            _ => "Warning recorded on the customer's history.",
        };
        return Results.Ok(new { message });
    }

    private static async Task<IResult> LiftSuspension(Guid id, HttpContext ctx, FoodyDb db)
    {
        var customer = await db.Accounts.SingleOrDefaultAsync(a => a.Id == id && !a.Deleted);
        if (customer is null)
        {
            return Results.NotFound();
        }

        customer.SuspendedUntil = null;
        customer.SuspensionReason = "";
        var ownerId = Accounts.Id(ctx);
        db.CustomerReports.Add(new CustomerReport
        {
            AccountId = id,
            ReportedBy = ownerId,
            Reason = "Suspension lifted by the owner.",
            Action = ModerationAction.Lift,
        });
        db.Audit.Add(new SecurityAudit { AccountId = ownerId, Kind = "CustomerLift", Reference = id.ToString() });

        await db.SaveChangesAsync();
        return Results.Ok(new { message = "Suspension lifted." });
    }
}
