using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;

namespace Foody;

/// <summary>Creates and edits menu items for the owner, with full validation.</summary>
public sealed class MenuService(FoodyDb db, Pricing pricing)
{
    private static readonly string[] EditableFields =
        ["name", "description", "category", "image", "photo", "sizes", "variantPrices", "ricePricing", "enabled"];

    private static readonly string[] BuiltInImages =
        ["burger", "pizza", "rice", "friedrice", "bakery", "sub", "placeholder"];

    private static readonly Regex UploadedPhoto = new(@"^/uploads/[a-f0-9]{32}\.(jpg|png|webp)$", RegexOptions.Compiled);

    /// <param name="id">The meal to edit, or null to add a new custom meal.</param>
    public async Task<IResult> SaveAsync(string? id, JsonObject body)
    {
        var entry = id is null ? null : await db.Menu.FindAsync(id);
        if (id is not null && entry is null)
        {
            return Results.NotFound();
        }

        var food = entry is null ? NewCustomMeal() : JsonNode.Parse(entry.Data)!.AsObject();
        foreach (var field in EditableFields.Where(body.ContainsKey))
        {
            food[field] = body[field]?.DeepClone();
        }

        ValidateBasics(food);
        if (Json.B(food["custom"]) && body["stockId"] is not null)
        {
            await SetCustomRecipeAsync(food, body);
        }
        ValidatePrices(food);

        // Make sure the meal can actually be priced before saving it.
        _ = pricing.Quote(food, pricing.Default(food));

        if (entry is null)
        {
            entry = new MenuEntry { Id = Json.S(food["id"]) };
            db.Menu.Add(entry);
        }
        entry.Data = food.ToJsonString();
        entry.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync();
        return Results.Ok(food);
    }

    private static JsonObject NewCustomMeal() => new()
    {
        ["id"] = "custom-" + Guid.NewGuid().ToString("N"),
        ["custom"] = true,
        ["recipe"] = new JsonObject(),
        ["extras"] = new JsonArray(),
        ["enabled"] = true,
        ["sizes"] = new JsonObject { ["Single"] = 1 },
    };

    private static void ValidateBasics(JsonObject food)
    {
        var name = Json.S(food["name"]);
        var category = Json.S(food["category"]);
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80
            || string.IsNullOrWhiteSpace(category) || category.Length > 40
            || Json.S(food["description"]).Length > 400)
        {
            throw new RuleException("Enter a name, category and a short description.");
        }

        if (food["photo"] is not null && !UploadedPhoto.IsMatch(Json.S(food["photo"])))
        {
            throw new RuleException("Upload the food photo first.");
        }

        if (!BuiltInImages.Contains(Json.S(food["image"])))
        {
            food["image"] = "placeholder";
        }

        var sizes = Json.O(food["sizes"]);
        if (sizes.Count is < 1 or > 4 || sizes.Any(s => s.Key.Length is < 1 or > 24 || !IsValidPrice(s.Value)))
        {
            throw new RuleException("Enter valid portion prices.");
        }
    }

    /// <summary>A custom meal uses one stock ingredient (for example 1 fish bun).</summary>
    private async Task SetCustomRecipeAsync(JsonObject food, JsonObject body)
    {
        var stockId = Json.S(body["stockId"]);
        if (stockId != "" && !await db.Stock.AnyAsync(s => s.Id == stockId))
        {
            throw new RuleException("Choose available stock.");
        }

        var quantity = Json.D(body["stockQty"], 1);
        if (quantity <= 0 || quantity > 1000)
        {
            throw new RuleException("Enter valid stock usage.");
        }

        food["recipe"] = stockId == "" ? new JsonObject() : new JsonObject { [stockId] = quantity };
    }

    private void ValidatePrices(JsonObject food)
    {
        var id = Json.S(food["id"]);
        var sizes = Json.O(food["sizes"]);

        if (pricing.Root["variants"]?[id] is JsonObject variants)
        {
            foreach (var variant in variants)
            {
                foreach (var size in sizes)
                {
                    if (!IsValidPrice(food["variantPrices"]?[variant.Key]?[size.Key]))
                    {
                        throw new RuleException("Enter every recipe and portion price.");
                    }
                }
            }
        }

        if (id == "rice")
        {
            var ricePricing = food["ricePricing"];
            foreach (var main in pricing.Root["mains"]!.AsObject())
            {
                var mainOk = IsValidPrice(ricePricing?["mains"]?[main.Key]);
                var extraOk = main.Key == "veg" || IsValidPrice(ricePricing?["mainExtras"]?[main.Key]);
                if (!mainOk || !extraOk)
                {
                    throw new RuleException("Enter valid rice meal and extra main prices.");
                }
            }

            if (!IsValidPrice(ricePricing?["yellow"], allowZero: true) || !IsValidPrice(ricePricing?["sideExtra"]))
            {
                throw new RuleException("Enter valid rice upgrades and extra side prices.");
            }
        }
    }

    /// <summary>A whole-rupee price from 1 (or 0 if allowed) up to 100,000.</summary>
    private static bool IsValidPrice(JsonNode? node, bool allowZero = false)
    {
        var value = Json.D(node, -1);
        return value >= (allowZero ? 0 : 1) && value <= 100000 && value == decimal.Truncate(value);
    }
}
