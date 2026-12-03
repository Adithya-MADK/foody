using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Foody.Tests;

public class OrderServiceTests
{
    private static async Task<(FoodyDb Db, OrderService Orders, CustomerAccount Customer)> SetUpAsync()
    {
        var db = TestData.NewDatabase();
        await TestData.SeedKitchenAsync(db);
        var customer = await TestData.AddCustomerAsync(db);
        var orders = new OrderService(db, TestData.Pricing(), TestData.CardPaymentsOff());
        return (db, orders, customer);
    }

    private static async Task<decimal> StockOf(FoodyDb db, string id) =>
        (await db.Stock.AsNoTracking().SingleAsync(s => s.Id == id)).Qty;

    [Fact]
    public async Task Order_is_priced_on_the_server_and_reserves_its_ingredients()
    {
        var (db, orders, customer) = await SetUpAsync();
        using var _ = db;

        var result = await orders.PlaceOrderAsync(TestData.TakeawayBurger(qty: 2), customer.Id);

        Assert.Equal(200, TestData.StatusOf(result));
        var order = await db.Orders.SingleAsync();
        Assert.Equal(OrderStatus.New, order.Status);
        Assert.Equal(1900m, order.Total); // 2 × 950, no delivery fee for takeaway
        Assert.Equal(8m, await StockOf(db, "buns"));
        Assert.Equal(4.7m, await StockOf(db, "chicken"));
    }

    [Fact]
    public async Task Retrying_the_same_request_does_not_create_a_second_order()
    {
        var (db, orders, customer) = await SetUpAsync();
        using var _ = db;
        var request = TestData.TakeawayBurger(requestId: Guid.NewGuid());

        await orders.PlaceOrderAsync(request, customer.Id);
        var retry = await orders.PlaceOrderAsync(request, customer.Id);

        Assert.Equal(200, TestData.StatusOf(retry));
        Assert.Equal(1, await db.Orders.CountAsync());
        Assert.Equal(9m, await StockOf(db, "buns")); // reserved once
    }

    [Fact]
    public async Task Reusing_a_request_id_with_different_details_is_refused()
    {
        var (db, orders, customer) = await SetUpAsync();
        using var _ = db;
        var requestId = Guid.NewGuid();

        await orders.PlaceOrderAsync(TestData.TakeawayBurger(requestId, qty: 1), customer.Id);
        var changed = await orders.PlaceOrderAsync(TestData.TakeawayBurger(requestId, qty: 3), customer.Id);

        Assert.Equal(409, TestData.StatusOf(changed));
        Assert.Equal(1, await db.Orders.CountAsync());
    }

    [Fact]
    public async Task Order_is_refused_when_there_is_not_enough_stock()
    {
        var (db, orders, customer) = await SetUpAsync();
        using var _ = db;

        var error = await Assert.ThrowsAsync<RuleException>(() =>
            orders.PlaceOrderAsync(TestData.TakeawayBurger(qty: 11), customer.Id));

        Assert.Contains("Burger buns", error.Message);
        Assert.Equal(0, await db.Orders.CountAsync());
        Assert.Equal(10m, await StockOf(db, "buns")); // nothing was taken
    }

    [Fact]
    public async Task Delivery_outside_the_radius_is_refused()
    {
        var (db, orders, customer) = await SetUpAsync();
        using var _ = db;
        var kandy = TestData.TakeawayBurger() with
        {
            Channel = "Delivery",
            Address = "Kandy",
            Latitude = 7.2906,
            Longitude = 80.6337,
        };

        await Assert.ThrowsAsync<RuleException>(() => orders.PlaceOrderAsync(kandy, customer.Id));
    }

    [Fact]
    public async Task Delivery_inside_the_radius_adds_the_delivery_fee()
    {
        var (db, orders, customer) = await SetUpAsync();
        using var _ = db;
        var nearby = TestData.TakeawayBurger() with
        {
            Channel = "Delivery",
            Address = "Bambalapitiya",
            Latitude = 6.8930,
            Longitude = 79.8560,
        };

        await orders.PlaceOrderAsync(nearby, customer.Id);

        Assert.Equal(950m + 250m, (await db.Orders.SingleAsync()).Total);
    }

    [Fact]
    public async Task No_orders_while_the_kitchen_is_paused()
    {
        var (db, orders, customer) = await SetUpAsync();
        using var _ = db;
        (await db.Settings.SingleAsync()).Open = false;
        await db.SaveChangesAsync();

        var error = await Assert.ThrowsAsync<RuleException>(() =>
            orders.PlaceOrderAsync(TestData.TakeawayBurger(), customer.Id));

        Assert.Contains("paused", error.Message);
    }

    [Fact]
    public async Task Suspended_customer_cannot_order()
    {
        var (db, orders, customer) = await SetUpAsync();
        using var _ = db;
        customer.SuspendedUntil = DateTime.UtcNow.AddDays(1);
        await db.SaveChangesAsync();

        var error = await Assert.ThrowsAsync<RuleException>(() =>
            orders.PlaceOrderAsync(TestData.TakeawayBurger(), customer.Id));

        Assert.Contains("suspended", error.Message);
    }
}
