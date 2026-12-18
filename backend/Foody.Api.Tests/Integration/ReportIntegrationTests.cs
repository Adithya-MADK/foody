using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Xunit;

namespace Foody.Tests.Integration;

public class ReportIntegrationTests(FoodyApp app) : IntegrationTest(app)
{
    private const string Day = "2026-03-10";

    /// <summary>Midday in Sri Lanka on that day.</summary>
    private static readonly DateTime Midday = new(2026, 3, 10, 6, 30, 0, DateTimeKind.Utc);

    [Fact]
    public async Task Order_counts_as_income_only_once_it_is_paid_and_completed()
    {
        var (customer, _) = await NewCustomerAsync();
        var owner = await SignInOwnerAsync();
        var order = await PlaceOrderAsync(customer, TestData.TakeawayBurger(qty: 2));

        await ReadAsync(await SetStatusAsync(owner, order, OrderStatus.Preparing));
        await ReadAsync(await SetStatusAsync(owner, order, OrderStatus.Ready));
        await ErrorAsync(await SetStatusAsync(owner, order, OrderStatus.Completed), HttpStatusCode.BadRequest); // not paid yet
        await ReadAsync(await MarkPaidAsync(owner, order));
        Assert.Equal(0, (int)(await TodayAsync())["count"]!); // paid, not completed

        await ReadAsync(await SetStatusAsync(owner, order, OrderStatus.Completed));

        var report = await TodayAsync();
        Assert.Equal(1, (int)report["count"]!);
        Assert.Equal(1900m, Money(report, "net"));
        Assert.Equal(order, (Guid)report["orders"]![0]!["id"]!);

        async Task<JsonObject> TodayAsync() => await ReadAsync(await owner.GetAsync("/api/admin/reports"));
    }

    [Fact]
    public async Task Totals_are_correct_and_only_include_real_sales()
    {
        var refunded = Sale("REFUNDED", Midday, 1000, delivery: 250);
        refunded.Status = OrderStatus.Cancelled;
        refunded.PaymentStatus = "Refunded";
        refunded.Refund = 1000;

        var unpaid = Sale("UNPAID", Midday);
        unpaid.PaymentStatus = "Pending";
        var cancelled = Sale("CANCELLED", Midday);
        cancelled.Status = OrderStatus.Cancelled;
        cancelled.PaymentStatus = "Expired";
        var cooking = Sale("COOKING", Midday);
        cooking.Status = OrderStatus.Preparing;

        await SaveAsync(Sale("A", Midday, 2000, discount: 200, delivery: 250), Sale("B", Midday, 1500), refunded, unpaid, cancelled, cooking);

        var report = await ReportAsync(await SignInOwnerAsync(), "day", Day);

        Assert.Equal(["A", "B", "REFUNDED"], Numbers(report));
        Assert.Equal(4500m, Money(report, "gross"));
        Assert.Equal(200m, Money(report, "discounts"));
        Assert.Equal(1000m, Money(report, "refunds"));
        Assert.Equal(3300m, Money(report, "net"));
        Assert.Equal(250m, Money(report, "delivery")); // the refunded order's fee is not income
        Assert.Equal(1100m, Money(report, "average"));
    }

    [Theory]
    [InlineData("day", "2026-03-10", "2026-03-09T18:30:00Z", "2026-03-10T18:30:00Z")]
    [InlineData("month", "2026-03", "2026-02-28T18:30:00Z", "2026-03-31T18:30:00Z")]
    [InlineData("year", "2026", "2025-12-31T18:30:00Z", "2026-12-31T18:30:00Z")]
    public async Task Periods_start_and_end_at_midnight_in_Sri_Lanka(string period, string value, string startUtc, string endUtc)
    {
        var start = DateTime.Parse(startUtc, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal);
        var end = DateTime.Parse(endUtc, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal);
        await SaveAsync(
            Sale("BEFORE", start.AddSeconds(-1)),
            Sale("FIRST", start),
            Sale("LAST", end.AddSeconds(-1)),
            Sale("AFTER", end));

        var report = await ReportAsync(await SignInOwnerAsync(), period, value);

        Assert.Equal(["FIRST", "LAST"], Numbers(report));
    }

    [Fact]
    public async Task Recording_a_refund_removes_the_sale_and_its_delivery_fee_from_income()
    {
        var sale = Sale("F1", Midday, 1000, delivery: 250);
        await SaveAsync(sale, Sale("F2", Midday, 600));
        var owner = await SignInOwnerAsync();
        var before = await ReportAsync(owner, "day", Day);
        Assert.Equal((1600m, 250m), (Money(before, "net"), Money(before, "delivery")));

        await ReadAsync(await owner.PostAsJsonAsync($"/api/admin/orders/{sale.Id}/refund-record", new { reference = "CASH-001" }));

        var after = await ReportAsync(owner, "day", Day);
        Assert.Equal((600m, 0m), (Money(after, "net"), Money(after, "delivery")));
        Assert.Equal(1000m, Money(after, "refunds"));
    }

    [Fact]
    public async Task Csv_has_every_order_and_matches_the_totals_of_a_long_report()
    {
        var sales = Enumerable.Range(1, 260).Select(i => Sale($"F{i:000}", Midday.AddSeconds(i), 1000.50m, discount: 0.25m)).ToArray();
        await SaveAsync(sales);
        var owner = await SignInOwnerAsync();

        var report = await ReportAsync(owner, "day", Day);
        var response = await owner.GetAsync($"/api/admin/reports.csv?period=day&value={Day}");
        var csv = await response.Content.ReadAsStringAsync();

        Assert.Equal("text/csv", response.Content.Headers.ContentType!.MediaType);
        var lines = csv.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var header = lines[0].Split(',').ToList();
        var rows = lines.Skip(1).Select(l => l.Split(',')).ToList();

        // The screen lists 250 orders, but the totals and the CSV cover all 260.
        Assert.Equal(250, (int)report["displayed"]!);
        Assert.Equal(260, (int)report["count"]!);
        Assert.Equal(sales.Select(s => s.Number), rows.Select(r => r[header.IndexOf("Order")]));
        var csvNet = rows.Sum(r => decimal.Parse(r[header.IndexOf("Net sales LKR")], CultureInfo.InvariantCulture));
        Assert.Equal(260 * 1000.25m, csvNet);
        Assert.Equal(csvNet, Money(report, "net"));
    }

    [Fact]
    public async Task Only_the_owner_can_read_reports()
    {
        var visitor = App.NewClient();
        var (customer, _) = await NewCustomerAsync();

        foreach (var url in new[] { "/api/admin/reports", "/api/admin/reports.csv" })
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await visitor.GetAsync(url)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await customer.GetAsync(url)).StatusCode);
        }
    }

    private static FoodOrder Sale(string number, DateTime paidAt, decimal subtotal = 1000, decimal discount = 0, decimal delivery = 0) => new()
    {
        ClientRequestId = Guid.NewGuid(),
        Number = number,
        Channel = delivery > 0 ? "Delivery" : "Takeaway",
        Status = OrderStatus.Completed,
        PaymentStatus = "Paid",
        PaidAt = paidAt,
        Subtotal = subtotal,
        Discount = discount,
        DeliveryFee = delivery,
        Total = subtotal - discount + delivery,
    };

    private Task SaveAsync(params FoodOrder[] orders) => App.DbAsync(async db =>
    {
        db.Orders.AddRange(orders);
        await db.SaveChangesAsync();
    });

    private static async Task<JsonObject> ReportAsync(HttpClient owner, string period, string value) =>
        await ReadAsync(await owner.GetAsync($"/api/admin/reports?period={period}&value={value}"));

    private static decimal Money(JsonObject report, string field) => (decimal)report[field]!;

    private static List<string> Numbers(JsonObject report) =>
        report["orders"]!.AsArray().Select(o => (string)o!["number"]!).Order().ToList();
}
