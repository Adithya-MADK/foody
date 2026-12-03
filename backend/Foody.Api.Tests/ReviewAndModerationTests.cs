using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Foody.Tests;

public class ReviewTests
{
    private static async Task<(FoodyDb Db, CustomerAccount Customer, FoodOrder Order)> CustomerWithOrderAsync(string status)
    {
        var db = TestData.NewDatabase();
        var customer = await TestData.AddCustomerAsync(db);
        var order = new FoodOrder { AccountId = customer.Id, ClientRequestId = Guid.NewGuid(), Number = "F1", Status = status };
        db.Orders.Add(order);
        await db.SaveChangesAsync();
        return (db, customer, order);
    }

    private static JsonObject Stars(int food, int service, int restaurant, string comment = "") => new()
    {
        ["food"] = food,
        ["service"] = service,
        ["restaurant"] = restaurant,
        ["comment"] = comment,
    };

    [Fact]
    public async Task Customer_can_review_a_completed_order_and_edit_it_later()
    {
        var (db, customer, order) = await CustomerWithOrderAsync(OrderStatus.Completed);
        using var _ = db;
        var ctx = TestData.SignedIn(customer);

        Assert.Equal(200, TestData.StatusOf(await ReviewEndpoints.SaveReview(order.Id, Stars(5, 4, 5, "Great"), ctx, db)));
        Assert.Equal(200, TestData.StatusOf(await ReviewEndpoints.SaveReview(order.Id, Stars(3, 3, 3), ctx, db)));

        var review = await db.Reviews.SingleAsync();
        Assert.Equal(3, review.FoodRating);
        Assert.Equal("Nimal", review.DisplayName); // first name only
    }

    [Fact]
    public async Task Order_must_be_completed_before_it_can_be_reviewed()
    {
        var (db, customer, order) = await CustomerWithOrderAsync(OrderStatus.Preparing);
        using var _ = db;

        await Assert.ThrowsAsync<RuleException>(() =>
            ReviewEndpoints.SaveReview(order.Id, Stars(5, 5, 5), TestData.SignedIn(customer), db));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task Ratings_must_be_one_to_five_stars(int stars)
    {
        var (db, customer, order) = await CustomerWithOrderAsync(OrderStatus.Completed);
        using var _ = db;

        await Assert.ThrowsAsync<RuleException>(() =>
            ReviewEndpoints.SaveReview(order.Id, Stars(stars, 5, 5), TestData.SignedIn(customer), db));
    }

    [Fact]
    public async Task Customer_cannot_review_someone_elses_order()
    {
        var (db, _, order) = await CustomerWithOrderAsync(OrderStatus.Completed);
        using var __ = db;
        var stranger = await TestData.AddCustomerAsync(db, email: "kamal@example.com");

        var result = await ReviewEndpoints.SaveReview(order.Id, Stars(1, 1, 1), TestData.SignedIn(stranger), db);

        Assert.Equal(404, TestData.StatusOf(result));
    }
}

public class ModerationTests
{
    private static async Task<(FoodyDb Db, CustomerAccount Owner, CustomerAccount Customer)> SetUpAsync()
    {
        var db = TestData.NewDatabase();
        var owner = await TestData.AddCustomerAsync(db, email: "owner@example.com");
        owner.Role = Roles.Owner;
        var customer = await TestData.AddCustomerAsync(db);
        db.Sessions.Add(new AccountSession { AccountId = customer.Id, TokenHash = "x", ExpiresAt = DateTime.UtcNow.AddDays(1) });
        await db.SaveChangesAsync();
        return (db, owner, customer);
    }

    private static JsonObject Report(string action, int? days = null) => new()
    {
        ["action"] = action,
        ["reason"] = "Placed fake orders",
        ["days"] = days,
    };

    [Fact]
    public async Task Suspending_signs_the_customer_out_and_records_the_report()
    {
        var (db, owner, customer) = await SetUpAsync();
        using var _ = db;

        await ModerationEndpoints.ReportCustomer(customer.Id, Report("Suspend", days: 7), TestData.SignedIn(owner), db);

        Assert.True(customer.IsSuspended);
        Assert.InRange(customer.SuspendedUntil!.Value, DateTime.UtcNow.AddDays(6.9), DateTime.UtcNow.AddDays(7.1));
        Assert.Empty(db.Sessions);
        Assert.Equal(ModerationAction.Suspend, (await db.CustomerReports.SingleAsync()).Action);
    }

    [Fact]
    public async Task Ban_closes_the_account_and_blocks_the_email()
    {
        var (db, owner, customer) = await SetUpAsync();
        using var _ = db;

        await ModerationEndpoints.ReportCustomer(customer.Id, Report("Ban"), TestData.SignedIn(owner), db);

        Assert.True(customer.Banned);
        Assert.True(customer.Deleted);
        Assert.Equal("Deleted customer", customer.Name);
        Assert.True(await Moderation.IsEmailBlockedAsync("nimal@example.com", db));
    }

    [Fact]
    public async Task Ban_waits_until_active_orders_are_finished()
    {
        var (db, owner, customer) = await SetUpAsync();
        using var _ = db;
        db.Orders.Add(new FoodOrder { AccountId = customer.Id, ClientRequestId = Guid.NewGuid(), Status = OrderStatus.Preparing });
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<RuleException>(() =>
            ModerationEndpoints.ReportCustomer(customer.Id, Report("Ban"), TestData.SignedIn(owner), db));
        Assert.False(customer.Deleted);
    }

    [Fact]
    public async Task Owner_cannot_report_another_owner()
    {
        var (db, owner, _) = await SetUpAsync();
        using var __ = db;

        await Assert.ThrowsAsync<RuleException>(() =>
            ModerationEndpoints.ReportCustomer(owner.Id, Report("Warning"), TestData.SignedIn(owner), db));
    }
}
