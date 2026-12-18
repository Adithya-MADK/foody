using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Foody.Tests.Integration;

public class OrderingIntegrationTests(FoodyApp app) : IntegrationTest(app)
{
    [Fact]
    public async Task Server_sets_the_price_even_when_the_client_sends_its_own_total()
    {
        var (customer, _) = await NewCustomerAsync();
        var order = JsonSerializer.SerializeToNode(TestData.TakeawayBurger(qty: 2), JsonSerializerOptions.Web)!.AsObject();
        order["total"] = 1;
        order["subtotal"] = 1;
        order["items"]![0]!["unitPrice"] = 1;

        var ticket = await ReadAsync(await customer.PostAsJsonAsync("/api/orders", order));

        Assert.Equal(1900m, (decimal)ticket["total"]!); // 2 × 950
        Assert.Equal(8m, await StockOfAsync("buns"));
        Assert.Equal(4.7m, await StockOfAsync("chicken"));
        var bunMovement = await App.DbAsync(db => db.Movements.SingleAsync(m => m.IngredientId == "buns"));
        Assert.Equal(("Reserve", -2m), (bunMovement.Kind, bunMovement.Qty));
    }

    [Fact]
    public async Task Visitor_who_is_not_signed_in_cannot_order()
    {
        var response = await OrderAsync(App.NewClient());

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(0, await OrderCountAsync());
        Assert.Equal(10m, await StockOfAsync("buns"));
    }

    [Fact]
    public async Task Last_portion_is_sold_once_when_two_customers_order_at_the_same_moment()
    {
        var race = await RaceForTheLastBurgerAsync();

        Assert.Single(race, r => r.Response.StatusCode == HttpStatusCode.OK);
        Assert.Equal(1, await OrderCountAsync());
        Assert.Equal(0m, await StockOfAsync("buns"));
        Assert.Equal(4.85m, await StockOfAsync("chicken")); // the loser's other ingredients were not taken
    }

    [Fact]
    public async Task Loser_of_the_last_portion_race_is_told_to_retry_and_then_that_it_is_sold_out()
    {
        var race = await RaceForTheLastBurgerAsync();

        var loser = Assert.Single(race, r => r.Response.StatusCode != HttpStatusCode.OK);
        Assert.Contains("Retry", await ErrorAsync(loser.Response, HttpStatusCode.Conflict));

        var retry = await OrderAsync(loser.Customer, loser.Order);
        Assert.Contains("Burger buns is unavailable", await ErrorAsync(retry, HttpStatusCode.BadRequest));
    }

    [Fact]
    public async Task Ten_customers_competing_for_three_portions_buy_exactly_three()
    {
        await SetStockAsync("buns", 3);
        var customers = new List<HttpClient>();
        for (var i = 0; i < 10; i++)
        {
            customers.Add((await NewCustomerAsync($"customer{i}@example.com")).Client);
        }

        App.Gate.HoldUntil(orders: 10);
        var results = await Task.WhenAll(customers.Select(OrderUntilAnsweredAsync));

        Assert.Equal(3, results.Count(status => status == HttpStatusCode.OK));
        Assert.Equal(7, results.Count(status => status == HttpStatusCode.BadRequest)); // sold out
        Assert.Equal(3, await OrderCountAsync());
        Assert.Equal(0m, await StockOfAsync("buns"));
    }

    [Fact]
    public async Task Cancelling_returns_the_stock_exactly_once()
    {
        var (customer, _) = await NewCustomerAsync();
        var order = await PlaceOrderAsync(customer, TestData.TakeawayBurger(qty: 2));
        Assert.Equal(8m, await StockOfAsync("buns"));

        var cancelled = await ReadAsync(await customer.PostAsync($"/api/orders/{order}/cancel", null));
        var again = await customer.PostAsync($"/api/orders/{order}/cancel", null);

        Assert.Equal(OrderStatus.Cancelled, (string)cancelled["status"]!);
        Assert.Equal(HttpStatusCode.BadRequest, again.StatusCode);
        Assert.Equal(10m, await StockOfAsync("buns"));
        Assert.Equal(5m, await StockOfAsync("chicken"));
    }

    [Fact]
    public async Task Ingredients_already_cooked_are_not_returned_when_the_owner_cancels()
    {
        var (customer, _) = await NewCustomerAsync();
        var owner = await SignInOwnerAsync();
        var order = await PlaceOrderAsync(customer);

        await ReadAsync(await SetStatusAsync(owner, order, OrderStatus.Preparing));
        await ReadAsync(await SetStatusAsync(owner, order, OrderStatus.Cancelled));

        Assert.Equal(9m, await StockOfAsync("buns"));
    }

    [Fact]
    public async Task Customer_cannot_see_or_cancel_someone_elses_order()
    {
        var (nimal, _) = await NewCustomerAsync();
        var (stranger, _) = await NewCustomerAsync("kamal@example.com");
        var order = await PlaceOrderAsync(nimal);

        Assert.Equal(HttpStatusCode.NotFound, (await stranger.GetAsync($"/api/orders/{order}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.PostAsync($"/api/orders/{order}/cancel", null)).StatusCode);

        var seenByNimal = await ReadAsync(await nimal.GetAsync($"/api/orders/{order}"));
        Assert.Equal(OrderStatus.New, (string)seenByNimal["status"]!);
    }

    [Fact]
    public async Task Expired_ingredients_cannot_be_sold()
    {
        var (customer, _) = await NewCustomerAsync();
        var yesterday = Pricing.Today.AddDays(-1);
        await App.DbAsync(db => db.Stock.Where(s => s.Id == "chicken")
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.Expires, yesterday)));

        var error = await ErrorAsync(await OrderAsync(customer), HttpStatusCode.BadRequest);

        Assert.Contains("Fresh chicken", error);
        Assert.Equal(0, await OrderCountAsync());
    }

    [Fact]
    public async Task Cart_lines_sharing_an_ingredient_are_checked_together()
    {
        var (customer, _) = await NewCustomerAsync();
        static CartInput SixBurgers() => new("burger", 6, new JsonObject { ["size"] = "Small" });

        // Each line alone fits in the 10 buns; together they need 12.
        var order = TestData.TakeawayBurger() with { Items = [SixBurgers(), SixBurgers()] };
        var error = await ErrorAsync(await OrderAsync(customer, order), HttpStatusCode.BadRequest);

        Assert.Contains("Burger buns", error);
        Assert.Equal(10m, await StockOfAsync("buns"));
    }

    [Fact]
    public async Task Menu_shows_a_meal_as_unavailable_after_its_last_portion_is_sold()
    {
        var (customer, _) = await NewCustomerAsync();
        await SetStockAsync("buns", 1.5m); // exactly one large burger
        var large = new CartInput("burger", 1, new JsonObject { ["size"] = "Large" });

        Assert.True(await BurgerAvailableAsync());
        await PlaceOrderAsync(customer, TestData.TakeawayBurger() with { Items = [large] });
        Assert.False(await BurgerAvailableAsync());
    }

    [Fact]
    public async Task Menu_shows_a_meal_as_available_while_its_smallest_portion_can_be_made()
    {
        var (customer, _) = await NewCustomerAsync();
        await SetStockAsync("buns", 1); // enough for a small burger, not a large one

        Assert.True(await BurgerAvailableAsync());
        await PlaceOrderAsync(customer); // and the small one really can be ordered
        Assert.False(await BurgerAvailableAsync());
    }

    private sealed record Attempt(HttpClient Customer, OrderInput Order, HttpResponseMessage Response);

    private async Task<Attempt[]> RaceForTheLastBurgerAsync()
    {
        await SetStockAsync("buns", 1);
        var (nimal, _) = await NewCustomerAsync();
        var (kamal, _) = await NewCustomerAsync("kamal@example.com");

        App.Gate.HoldUntil(orders: 2);
        return await Task.WhenAll(AttemptAsync(nimal), AttemptAsync(kamal));

        static async Task<Attempt> AttemptAsync(HttpClient customer)
        {
            var order = TestData.TakeawayBurger();
            return new(customer, order, await OrderAsync(customer, order));
        }
    }

    /// <summary>Repeats the same request while the API answers "retry".</summary>
    private static async Task<HttpStatusCode> OrderUntilAnsweredAsync(HttpClient customer)
    {
        var order = TestData.TakeawayBurger();
        for (var attempt = 0; attempt < 25; attempt++)
        {
            var status = (await OrderAsync(customer, order)).StatusCode;
            if (status != HttpStatusCode.Conflict)
            {
                return status;
            }
            await Task.Delay(Random.Shared.Next(10, 60));
        }
        return HttpStatusCode.Conflict;
    }

    private async Task<bool> BurgerAvailableAsync()
    {
        var menu = await ReadAsync(await App.NewClient().GetAsync("/api/menu"));
        return (bool)menu["menu"]!.AsArray().Single(m => (string)m!["id"]! == "burger")!["available"]!;
    }
}
