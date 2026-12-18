using System.Net;
using Xunit;

namespace Foody.Tests.Integration;

public class DuplicateOrderIntegrationTests(FoodyApp app) : IntegrationTest(app)
{
    [Fact]
    public async Task Double_tap_creates_one_order_and_a_retry_returns_it()
    {
        var (customer, _) = await NewCustomerAsync();
        var order = TestData.TakeawayBurger();

        App.Gate.HoldUntil(orders: 2);
        var responses = await Task.WhenAll(OrderAsync(customer, order), OrderAsync(customer, order));

        var first = Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        var second = Assert.Single(responses, r => r.StatusCode != HttpStatusCode.OK);
        Assert.Contains("Retry", await ErrorAsync(second, HttpStatusCode.Conflict));
        Assert.Equal(1, await OrderCountAsync());
        Assert.Equal(9m, await StockOfAsync("buns"));

        var originalId = (Guid)(await ReadAsync(first))["id"]!;
        Assert.Equal(originalId, await PlaceOrderAsync(customer, order));
        Assert.Equal(1, await OrderCountAsync());
    }

    [Fact]
    public async Task Retry_still_returns_the_order_after_the_item_sells_out()
    {
        var (customer, _) = await NewCustomerAsync();
        await SetStockAsync("buns", 1);
        var order = TestData.TakeawayBurger();

        var id = await PlaceOrderAsync(customer, order);
        Assert.Equal(0m, await StockOfAsync("buns"));

        Assert.Equal(id, await PlaceOrderAsync(customer, order));
        Assert.Equal(0m, await StockOfAsync("buns"));
    }

    [Fact]
    public async Task Another_customer_reusing_a_request_id_learns_nothing_about_the_order()
    {
        var (nimal, _) = await NewCustomerAsync();
        var (stranger, _) = await NewCustomerAsync("kamal@example.com");
        var order = TestData.TakeawayBurger();
        await PlaceOrderAsync(nimal, order);

        var body = await ReadAsync(await OrderAsync(stranger, order), HttpStatusCode.Conflict);

        Assert.Equal(["error"], body.Select(p => p.Key)); // no order details
        Assert.Equal(1, await OrderCountAsync());
        Assert.Equal(9m, await StockOfAsync("buns"));
    }
}
