using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;

namespace Foody;

/// <summary>Owner income reports by day, month or year, as JSON or CSV.</summary>
public static class ReportEndpoints
{
    private static readonly TimeSpan SriLankaOffset = TimeSpan.FromHours(5.5);

    public static RouteGroupBuilder MapReportEndpoints(this RouteGroupBuilder owner)
    {
        owner.MapGet("/reports", GetReport);
        owner.MapGet("/reports.csv", GetReportCsv);
        return owner;
    }

    private static async Task<IResult> GetReport(string? period, string? value, FoodyDb db)
    {
        var sales = SalesIn(db, period, value);

        var count = await sales.CountAsync();
        var gross = await sales.SumAsync(o => (decimal?)o.Subtotal) ?? 0;
        var discounts = await sales.SumAsync(o => (decimal?)o.Discount) ?? 0;
        var refunds = await sales.SumAsync(o => (decimal?)o.Refund) ?? 0;
        var delivery = await sales.SumAsync(o => (decimal?)(o.PaymentStatus == "Refunded" ? 0 : o.DeliveryFee)) ?? 0;
        var net = gross - discounts - refunds;

        var rows = await sales
            .OrderByDescending(o => o.PaidAt)
            .Take(250)
            .Select(o => new { o.Id, o.Number, o.Channel, o.Subtotal, o.Discount, o.Refund, o.DeliveryFee, o.Total, o.PaidAt, o.PaymentStatus })
            .ToListAsync();

        return Results.Ok(new
        {
            period,
            value,
            gross,
            discounts,
            refunds,
            net,
            delivery,
            count,
            average = count == 0 ? 0 : net / count,
            orders = rows,
            displayed = rows.Count,
        });
    }

    private static async Task<IResult> GetReportCsv(string? period, string? value, FoodyDb db)
    {
        var rows = await SalesIn(db, period, value)
            .OrderBy(o => o.PaidAt)
            .Select(o => new { o.Number, o.PaidAt, o.Channel, o.Payment, o.Subtotal, o.Discount, o.Refund, o.DeliveryFee, o.PaymentStatus })
            .ToListAsync();

        static string Money(decimal v) => v.ToString(CultureInfo.InvariantCulture);

        var csv = new StringBuilder("Order,Paid UTC,Channel,Payment,Gross LKR,Discount LKR,Refund LKR,Net sales LKR,Net delivery LKR\r\n");
        foreach (var o in rows)
        {
            csv.AppendLine(string.Join(',',
                o.Number,
                o.PaidAt?.ToString("O"),
                o.Channel,
                o.Payment,
                Money(o.Subtotal),
                Money(o.Discount),
                Money(o.Refund),
                Money(o.Subtotal - o.Discount - o.Refund),
                Money(o.PaymentStatus == "Refunded" ? 0 : o.DeliveryFee)));
        }

        return Results.File(Encoding.UTF8.GetBytes(csv.ToString()), "text/csv", "foody-sales.csv");
    }

    /// <summary>Completed paid orders and refunded orders paid within the chosen period.</summary>
    private static IQueryable<FoodOrder> SalesIn(FoodyDb db, string? period, string? value)
    {
        var (start, end) = Period(period ?? "day", value ?? Pricing.Today.ToString("yyyy-MM-dd"));

        return db.Orders.AsNoTracking().Where(o =>
            ((o.Status == OrderStatus.Completed && o.PaymentStatus == "Paid") || o.PaymentStatus == "Refunded")
            && o.PaidAt >= start
            && o.PaidAt < end);
    }

    /// <summary>Turns "day"/"month"/"year" + a date into a UTC range for Sri Lankan local time.</summary>
    private static (DateTime Start, DateTime End) Period(string period, string value)
    {
        DateTime start, end;

        if (period == "year")
        {
            if (!int.TryParse(value[..Math.Min(4, value.Length)], out var year) || year is < 2020 or > 2100)
            {
                throw new RuleException("Choose a valid year.");
            }
            start = new DateTime(year, 1, 1);
            end = start.AddYears(1);
        }
        else if (period == "month")
        {
            if (!DateTime.TryParse(value + "-01", CultureInfo.InvariantCulture, out start))
            {
                throw new RuleException("Choose a valid month.");
            }
            end = start.AddMonths(1);
        }
        else
        {
            if (!DateTime.TryParse(value, CultureInfo.InvariantCulture, out start))
            {
                throw new RuleException("Choose a valid day.");
            }
            start = start.Date;
            end = start.AddDays(1);
        }

        return (
            DateTime.SpecifyKind(start - SriLankaOffset, DateTimeKind.Utc),
            DateTime.SpecifyKind(end - SriLankaOffset, DateTimeKind.Utc));
    }
}
