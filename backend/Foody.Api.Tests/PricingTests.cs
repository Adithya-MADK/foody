using System.Text.Json.Nodes;
using Xunit;

namespace Foody.Tests;

public class PricingTests
{
    private readonly Pricing pricing = TestData.Pricing();

    [Fact]
    public void Small_burger_uses_the_menu_price_and_one_portion_of_ingredients()
    {
        var quote = pricing.Quote(TestData.Meal("burger"), new JsonObject { ["size"] = "Small" });

        Assert.Equal(950m, quote.Price);
        Assert.Equal(1m, quote.Recipe["buns"]);
        Assert.Equal(0.15m, quote.Recipe["chicken"]);
    }

    [Fact]
    public void Large_burger_gets_a_double_chicken_fillet_and_extra_bun()
    {
        var quote = pricing.Quote(TestData.Meal("burger"), new JsonObject { ["size"] = "Large" });

        Assert.Equal(1450m, quote.Price);
        Assert.Equal(1.5m, quote.Recipe["buns"]);
        Assert.Equal(0.30m, quote.Recipe["chicken"]);
    }

    [Fact]
    public void Paid_extra_adds_its_price_and_ingredients()
    {
        var config = new JsonObject { ["size"] = "Small", ["extras"] = new JsonArray("cheese") };

        var quote = pricing.Quote(TestData.Meal("burger"), config);

        Assert.Equal(950m + 180m, quote.Price);
        Assert.Equal(0.025m, quote.Recipe["cheese"]);
    }

    [Fact]
    public void Customer_cannot_choose_a_portion_that_is_not_on_the_menu()
    {
        var error = Assert.Throws<RuleException>(() =>
            pricing.Quote(TestData.Meal("burger"), new JsonObject { ["size"] = "Giant" }));

        Assert.Contains("portion", error.Message);
    }

    [Fact]
    public void Customer_cannot_add_an_extra_the_meal_does_not_offer()
    {
        var config = new JsonObject { ["size"] = "Small", ["extras"] = new JsonArray("mushrooms") };

        Assert.Throws<RuleException>(() => pricing.Quote(TestData.Meal("burger"), config));
    }

    [Fact]
    public void Kottu_price_depends_on_the_chosen_type()
    {
        var config = new JsonObject { ["size"] = "Full", ["type"] = "cheese-seafood" };

        var quote = pricing.Quote(TestData.Meal("kottu"), config);

        Assert.Equal(1750m, quote.Price);
    }

    [Fact]
    public void Veg_rice_and_curry_allows_five_sides_but_a_chicken_meal_only_four()
    {
        JsonObject RiceMeal(string main) => new()
        {
            ["size"] = "Single",
            ["main"] = main,
            ["rice"] = "rice",
            ["curries"] = new JsonArray("dhal", "potato", "greens", "beans", "pumpkin"),
        };

        var veg = pricing.Quote(TestData.Meal("rice"), RiceMeal("veg"));
        Assert.Equal(350m, veg.Price);

        Assert.Throws<RuleException>(() => pricing.Quote(TestData.Meal("rice"), RiceMeal("chicken")));
    }

    [Fact]
    public void Every_meal_on_the_starting_menu_can_be_priced_with_its_default_choices()
    {
        var menu = TestData.Pricing().Root["menu"]!.AsArray();

        foreach (var item in menu)
        {
            var food = item!.AsObject();
            var quote = pricing.Quote(food, pricing.Default(food));
            Assert.True(quote.Price > 0, $"{Json.S(food["id"])} should have a price");
        }
    }

    [Theory]
    [InlineData("burger", "Small")]
    [InlineData("pizza", "Regular")]
    [InlineData("friedrice", "Regular")]
    [InlineData("kottu", "Regular")]
    [InlineData("sub", "Small")]
    public void Default_portion_is_the_cheapest_whatever_order_the_sizes_are_stored_in(string mealId, string expected)
    {
        var meal = TestData.Meal(mealId);
        var reversed = meal.DeepClone().AsObject();
        reversed["sizes"] = new JsonObject(meal["sizes"]!.AsObject().Reverse()
            .Select(s => KeyValuePair.Create(s.Key, s.Value?.DeepClone())));

        Assert.Equal(expected, (string)pricing.Default(meal)["size"]!);
        Assert.Equal(expected, (string)pricing.Default(reversed)["size"]!);
    }

    [Fact]
    public void Default_portion_is_the_smaller_one_when_prices_are_equal()
    {
        var meal = TestData.Meal("burger");
        meal["sizes"] = new JsonObject { ["Large"] = 950, ["Small"] = 950 };

        Assert.Equal("Small", (string)pricing.Default(meal)["size"]!);
    }

    [Fact]
    public void Distance_is_zero_at_the_kitchen_and_about_11_km_for_a_tenth_of_a_degree_north()
    {
        var shop = new ShopSettings { Latitude = 6.9271, Longitude = 79.8612 };

        Assert.Equal(0, Pricing.Distance(6.9271, 79.8612, shop), precision: 6);
        Assert.InRange(Pricing.Distance(7.0271, 79.8612, shop), 11.0, 11.2);
    }
}
