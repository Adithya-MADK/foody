using System.Text.Json.Nodes;

namespace Foody;

/// <summary>The price of one meal line and the ingredients it uses.</summary>
public sealed record LineQuote(decimal Price, Dictionary<string, decimal> Recipe);

/// <summary>
/// Calculates prices and ingredient usage on the server, so the customer can
/// never change the price they pay.
/// </summary>
public sealed class Pricing(CatalogData catalog)
{
    private static readonly TimeZoneInfo SriLanka = TimeZoneInfo.FindSystemTimeZoneById("Asia/Colombo");

    public JsonObject Root => catalog.Data;

    /// <summary>Today's date in Sri Lanka.</summary>
    public static DateOnly Today => DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, SriLanka));

    public LineQuote Quote(JsonObject food, JsonObject config)
    {
        var id = Json.S(food["id"]);
        var size = Json.S(config["size"]);
        var sizes = Json.O(food["sizes"]);

        if (!sizes.ContainsKey(size))
        {
            throw new RuleException("Select an available portion.");
        }
        if (id == "kottu" && config.Any(k => k.Key is not ("size" or "type")))
        {
            throw new RuleException("Kottu supports type and portion only.");
        }
        if (id == "sub" && config.Any(k => k.Key is not ("size" or "filling")))
        {
            throw new RuleException("Select submarine filling and size only.");
        }

        var factor = PortionFactor(size);
        var price = Json.D(sizes[size]);
        var recipe = new Dictionary<string, decimal>();

        void Add(string ingredient, decimal amount)
        {
            if (amount > 0)
            {
                recipe[ingredient] = recipe.GetValueOrDefault(ingredient) + amount;
            }
        }

        // Base recipe, scaled by portion size
        foreach (var entry in Json.O(food["recipe"]))
        {
            var amount = Json.D(entry.Value);
            Add(entry.Key, entry.Key switch
            {
                "subroll" => amount,
                "buns" => id == "burger" && size == "Large" ? amount + .5m : amount,
                "eggs" => decimal.Ceiling(amount * factor),
                "chicken" when id == "burger" => amount * (size == "Large" ? 2 : 1),
                _ => amount * factor,
            });
        }

        // Meals with recipe variants (submarine filling, kottu / fried rice type)
        if (id is "sub" or "kottu" or "friedrice")
        {
            var type = Json.S(config[id == "sub" ? "filling" : "type"]);
            var variants = Json.O(Root["variants"]?[id]);
            if (!variants.ContainsKey(type))
            {
                throw new RuleException("Select an available meal recipe.");
            }

            price = Json.D(food["variantPrices"]?[type]?[size], Json.D(sizes[size]));
            foreach (var entry in Json.O(variants[type]?["recipe"]))
            {
                var amount = Json.D(entry.Value) * factor;
                Add(entry.Key, entry.Key is "eggs" or "sausage" ? decimal.Ceiling(amount) : amount);
            }
        }

        // Paid extras
        var extras = Json.A(config["extras"]).Select(n => Json.S(n)).Distinct().ToList();
        var allowedExtras = Json.A(food["extras"]).Select(n => Json.S(n)).ToHashSet();
        foreach (var extra in extras)
        {
            if (!allowedExtras.Contains(extra))
            {
                throw new RuleException("That extra is not available for this meal.");
            }

            var definition = Root["extras"]![extra]!;
            price += Json.D(definition["price"]);
            foreach (var entry in Json.O(definition["recipe"]))
            {
                Add(entry.Key, Json.D(entry.Value));
            }
        }

        if (id == "rice")
        {
            price = QuoteRiceMeal(food, config, Add);
        }

        if (price <= 0 || price > 100000)
        {
            throw new RuleException("Invalid menu price.");
        }

        return new LineQuote(price, recipe);
    }

    private decimal QuoteRiceMeal(JsonObject food, JsonObject config, Action<string, decimal> add)
    {
        var main = Json.S(config["main"]);
        var mains = Json.O(Root["mains"]);
        if (!mains.ContainsKey(main))
        {
            throw new RuleException("Choose a main curry.");
        }

        var rice = Json.S(config["rice"]);
        if (rice is not ("rice" or "redrice" or "yellowrice"))
        {
            throw new RuleException("Choose your rice.");
        }

        var curries = Json.A(config["curries"]).Select(n => Json.S(n)).Distinct().ToList();
        var maxSides = main == "veg" ? 5 : 4;
        if (curries.Count > maxSides || curries.Any(c => Root["curries"]?[c] is null))
        {
            throw new RuleException("Choose up to 4 sides, or 5 for a veg meal.");
        }

        var ricePricing = food["ricePricing"];
        var price = Json.D(ricePricing?["mains"]?[main], Json.D(mains[main]?["price"]));
        if (rice == "yellowrice")
        {
            price += Json.D(ricePricing?["yellow"], 50);
        }

        add(rice, .2m);
        if (main != "veg")
        {
            add(Json.S(mains[main]?["ingredient"]), Json.D(mains[main]?["qty"]));
        }
        foreach (var curry in curries)
        {
            var side = Root["curries"]![curry]!;
            add(Json.S(side["ingredient"]), Json.D(side["qty"]));
        }

        foreach (var pair in Json.O(config["mainExtras"]))
        {
            var definition = mains[pair.Key];
            var count = Json.D(pair.Value);
            if (definition?["ingredient"] is null || !IsValidPortionCount(count))
            {
                throw new RuleException("Invalid extra main portion.");
            }

            price += Json.D(ricePricing?["mainExtras"]?[pair.Key], Json.D(definition["extra"])) * count;
            add(Json.S(definition["ingredient"]), Json.D(definition["qty"]) * count);
        }

        foreach (var pair in Json.O(config["sideExtras"]))
        {
            var definition = Root["curries"]?[pair.Key];
            var count = Json.D(pair.Value);
            if (definition is null || !IsValidPortionCount(count))
            {
                throw new RuleException("Invalid extra side portion.");
            }

            price += Json.D(ricePricing?["sideExtra"], 80) * count;
            add(Json.S(definition["ingredient"]), Json.D(definition["qty"]) * count);
        }

        return price;
    }

    /// <summary>The configuration a meal has before the customer changes anything.</summary>
    public JsonObject Default(JsonObject food)
    {
        var id = Json.S(food["id"]);
        var size = DefaultSize(food, id switch { "sub" => "bbq", "kottu" or "friedrice" => "chicken", _ => "" });

        return id switch
        {
            "sub" => new() { ["size"] = size, ["filling"] = "bbq" },
            "kottu" => new() { ["size"] = size, ["type"] = "chicken" },
            "friedrice" => new() { ["size"] = size, ["type"] = "chicken", ["extras"] = new JsonArray(), ["spice"] = "Medium" },
            "rice" => new()
            {
                ["size"] = "Single",
                ["main"] = "chicken",
                ["rice"] = "rice",
                ["curries"] = new JsonArray("dhal", "potato", "greens", "beans"),
                ["extras"] = new JsonArray(),
                ["mainExtras"] = new JsonObject(),
                ["sideExtras"] = new JsonObject(),
            },
            _ => new() { ["size"] = size, ["extras"] = new JsonArray(), ["spice"] = "Medium" },
        };
    }

    /// <summary>Straight-line distance in km from the kitchen (haversine formula).</summary>
    public static double Distance(double lat, double lng, ShopSettings shop)
    {
        static double Radians(double degrees) => degrees * Math.PI / 180;

        var a = Math.Pow(Math.Sin(Radians(lat - shop.Latitude) / 2), 2)
            + Math.Cos(Radians(shop.Latitude)) * Math.Cos(Radians(lat))
            * Math.Pow(Math.Sin(Radians(lng - shop.Longitude) / 2), 2);

        return 6371 * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }

    /// <summary>
    /// The cheapest portion, then the smaller one if prices are equal. Never the
    /// first one stored: PostgreSQL does not keep the order of JSON keys. The web
    /// (engine.js) and mobile (catalog.dart) apps use the same rule.
    /// </summary>
    private static string DefaultSize(JsonObject food, string type) =>
        Json.O(food["sizes"])
            .OrderBy(s => Json.D(food["variantPrices"]?[type]?[s.Key], Json.D(s.Value)))
            .ThenBy(s => PortionFactor(s.Key))
            .ThenBy(s => s.Key, StringComparer.Ordinal)
            .First().Key;

    private static decimal PortionFactor(string size) => size switch
    {
        "Large" or "Full" => 1.5m,
        "Medium" => 1.3m,
        _ => 1m,
    };

    private static bool IsValidPortionCount(decimal count) =>
        count >= 0 && count <= 20 && count == decimal.Truncate(count);
}
