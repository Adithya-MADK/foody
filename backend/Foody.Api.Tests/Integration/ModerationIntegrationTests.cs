using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Foody.Tests.Integration;

public class ModerationIntegrationTests(FoodyApp app) : IntegrationTest(app)
{
    private const string Reason = "Placed fake orders";

    [Fact]
    public async Task Warning_is_recorded_but_does_not_restrict_the_customer()
    {
        var (customer, account) = await NewCustomerAsync();
        var owner = await SignInOwnerAsync();

        await ReadAsync(await ReportAsync(owner, account.Id, "Warning"));

        await PlaceOrderAsync(customer); // same session still works
        var history = await ReadAsync(await owner.GetAsync($"/api/admin/customers/{account.Id}/reports"));
        var report = Assert.Single(history["reports"]!.AsArray())!;
        Assert.Equal("Warning", (string)report["action"]!);
        Assert.Equal(Reason, (string)report["reason"]!);
    }

    [Fact]
    public async Task Suspension_ends_the_session_at_once_and_sign_in_shows_the_reason()
    {
        var (customer, account) = await NewCustomerAsync();
        var owner = await SignInOwnerAsync();

        await ReadAsync(await ReportAsync(owner, account.Id, "Suspend", days: 7));

        Assert.Equal(HttpStatusCode.Unauthorized, (await OrderAsync(customer)).StatusCode);
        Assert.Equal(0, await OrderCountAsync());
        var error = await ErrorAsync(await LoginAsync(App.NewClient(), account.Email), HttpStatusCode.Forbidden);
        Assert.Contains("suspended until", error);
        Assert.Contains(Reason, error);
    }

    [Fact]
    public async Task Lifting_a_suspension_lets_the_customer_back_in_and_stays_in_the_history()
    {
        var account = await AddCustomerAsync();
        var owner = await SignInOwnerAsync();
        await ReadAsync(await ReportAsync(owner, account.Id, "Suspend", days: 30));
        await ErrorAsync(await LoginAsync(App.NewClient(), account.Email), HttpStatusCode.Forbidden);

        await ReadAsync(await owner.PostAsync($"/api/admin/customers/{account.Id}/lift", null));

        await PlaceOrderAsync(await SignInAsync(account.Email));
        var history = await ReadAsync(await owner.GetAsync($"/api/admin/customers/{account.Id}/reports"));
        Assert.Equal(["Lift", "Suspend"], history["reports"]!.AsArray().Select(r => (string)r!["action"]!)); // newest first
    }

    [Fact]
    public async Task Suspension_that_has_run_out_no_longer_blocks_the_customer()
    {
        var account = await AddCustomerAsync();
        var owner = await SignInOwnerAsync();
        await ReadAsync(await ReportAsync(owner, account.Id, "Suspend", days: 1));

        var justEnded = DateTime.UtcNow.AddSeconds(-1);
        await App.DbAsync(db => db.Accounts.Where(a => a.Id == account.Id)
            .ExecuteUpdateAsync(s => s.SetProperty(a => a.SuspendedUntil, justEnded)));

        await PlaceOrderAsync(await SignInAsync(account.Email));
    }

    [Fact]
    public async Task Banned_customer_is_signed_out_and_cannot_return_with_the_same_email()
    {
        var (customer, account) = await NewCustomerAsync();
        var owner = await SignInOwnerAsync();

        await ReadAsync(await ReportAsync(owner, account.Id, "Ban"));

        Assert.Equal(HttpStatusCode.Unauthorized, (await customer.GetAsync("/api/account/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await LoginAsync(App.NewClient(), account.Email)).StatusCode);

        var visitor = App.NewClient();
        var banned = await ReadAsync(await visitor.PostAsJsonAsync("/api/auth/register", new { email = "NIMAL@example.com", name = "Nimal" }));
        var allowed = await ReadAsync(await visitor.PostAsJsonAsync("/api/auth/register", new { email = "new@example.com", name = "New" }));

        Assert.Equal((string)allowed["message"]!, (string)banned["message"]!); // the reply does not reveal the ban
        Assert.Single(App.Mailbox.To("new@example.com"));
        Assert.Empty(App.Mailbox.To(account.Email));
        Assert.False(await App.DbAsync(db => db.Accounts.AnyAsync(a => a.Email == account.Email)));
    }

    [Fact]
    public async Task Ban_removes_personal_details_but_keeps_the_order_for_the_accounts()
    {
        var (customer, account) = await NewCustomerAsync();
        var owner = await SignInOwnerAsync();
        await ReadAsync(await customer.PostAsJsonAsync("/api/account/addresses",
            new { label = "Home", address = "12 Galle Road", latitude = 6.8930, longitude = 79.8560 }));
        var orderId = await PlaceOrderAsync(customer, TestData.TakeawayBurger() with
        {
            Channel = "Delivery",
            Address = "12 Galle Road",
            Latitude = 6.8930,
            Longitude = 79.8560,
        });
        await ReadAsync(await customer.PostAsync($"/api/orders/{orderId}/cancel", null));

        await ReadAsync(await ReportAsync(owner, account.Id, "Ban"));

        var order = await App.DbAsync(db => db.Orders.SingleAsync());
        Assert.Equal("Deleted customer", order.Customer);
        Assert.Equal("", order.Phone);
        Assert.Equal("", order.Address);
        Assert.Null(order.Latitude);
        Assert.Null(order.Longitude);
        Assert.Equal(1200m, order.Total); // 950 + 250 delivery
        Assert.Equal(0, await App.DbAsync(db => db.Addresses.CountAsync()));
    }

    [Fact]
    public async Task Report_cannot_cite_an_order_from_another_customer()
    {
        var accused = await AddCustomerAsync();
        var (someoneElse, _) = await NewCustomerAsync("kamal@example.com");
        var owner = await SignInOwnerAsync();
        var order = await PlaceOrderAsync(someoneElse);

        var response = await ReportAsync(owner, accused.Id, "Suspend", days: 7, orderId: order);

        Assert.Contains("does not belong", await ErrorAsync(response, HttpStatusCode.BadRequest));
        await AssertUntouchedAsync(accused.Id);
    }

    [Fact]
    public async Task Customers_cannot_use_the_moderation_endpoints()
    {
        var (customer, _) = await NewCustomerAsync();
        var victim = await AddCustomerAsync("kamal@example.com");

        Assert.Equal(HttpStatusCode.Forbidden, (await ReportAsync(customer, victim.Id, "Ban")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await customer.PostAsync($"/api/admin/customers/{victim.Id}/lift", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await customer.GetAsync("/api/admin/customers")).StatusCode);
        await AssertUntouchedAsync(victim.Id);
    }

    [Theory]
    [InlineData("Suspend", 0, Reason)]
    [InlineData("Suspend", 91, Reason)]
    [InlineData("Suspend", 7, "bad")]
    [InlineData("Delete", 7, Reason)]
    public async Task Invalid_reports_are_refused_and_change_nothing(string action, int days, string reason)
    {
        var account = await AddCustomerAsync();
        var owner = await SignInOwnerAsync();

        var response = await ReportAsync(owner, account.Id, action, days, reason);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        await AssertUntouchedAsync(account.Id);
    }

    private static Task<HttpResponseMessage> ReportAsync(
        HttpClient client, Guid customer, string action, int? days = null, string reason = Reason, Guid? orderId = null) =>
        client.PostAsJsonAsync($"/api/admin/customers/{customer}/report", new { action, reason, days, orderId });

    private Task AssertUntouchedAsync(Guid id) => App.DbAsync(async db =>
    {
        var account = await db.Accounts.SingleAsync(a => a.Id == id);
        Assert.Null(account.SuspendedUntil);
        Assert.False(account.Banned);
        Assert.False(account.Deleted);
        Assert.Equal(0, await db.CustomerReports.CountAsync());
    });
}
