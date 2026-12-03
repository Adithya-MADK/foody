using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;

namespace Foody;

/// <summary>
/// Applies EF Core migrations and fills an empty database with the starting menu,
/// stock list, settings and the owner account.
/// </summary>
public static class DatabaseSeeder
{
    private static readonly string[] ShortLifeIngredients = ["chicken", "fish", "yellowrice"];

    public static async Task MigrateAndSeedAsync(WebApplication app)
    {
        using var scope = app.Services.CreateScope();
        var services = scope.ServiceProvider;
        var db = services.GetRequiredService<FoodyDb>();
        var catalog = services.GetRequiredService<CatalogData>().Data;

        await db.Database.MigrateAsync();

        if (!await db.Menu.AnyAsync())
        {
            foreach (var item in catalog["menu"]!.AsArray())
            {
                db.Menu.Add(new MenuEntry { Id = Json.S(item!["id"]), Data = item.ToJsonString() });
            }
        }

        if (!await db.Stock.AnyAsync())
        {
            foreach (var item in catalog["stock"]!.AsArray())
            {
                var id = Json.S(item!["id"]);
                db.Stock.Add(new Ingredient
                {
                    Id = id,
                    Name = Json.S(item["name"]),
                    Category = Json.S(item["category"]),
                    Emoji = Json.S(item["emoji"]),
                    Unit = Json.S(item["unit"]),
                    Qty = 0, // stock starts empty; the owner receives real stock
                    Min = Json.D(item["min"]),
                    Cost = Json.D(item["cost"]),
                    Expires = Pricing.Today.AddDays(ShortLifeIngredients.Contains(id) ? 2 : 14),
                });
            }
        }

        if (!await db.Settings.AnyAsync())
        {
            var allCurriesOn = new JsonObject(catalog["curries"]!.AsObject()
                .Select(c => new KeyValuePair<string, JsonNode?>(c.Key, JsonValue.Create(true))));
            db.Settings.Add(new ShopSettings { CurryAvailability = allCurriesOn.ToJsonString() });
        }

        await db.SaveChangesAsync();
        await EnsureOwnerAsync(db, services, app.Configuration);
    }

    /// <summary>
    /// Creates the owner account on first start. Without an initial password,
    /// the owner gets a password setup link by email.
    /// </summary>
    private static async Task EnsureOwnerAsync(FoodyDb db, IServiceProvider services, IConfiguration config)
    {
        if (await db.Accounts.AnyAsync(a => a.Role == Roles.Owner && !a.Deleted))
        {
            return;
        }

        var email = Accounts.NormalizeEmail(config["Owner:Email"]
            ?? throw new InvalidOperationException("Set Owner__Email before first startup."));

        var initialPassword = config["Owner:InitialPassword"];
        var password = string.IsNullOrWhiteSpace(initialPassword) ? Accounts.RandomToken() : initialPassword;
        Accounts.CheckPassword(password);

        var owner = new CustomerAccount { Email = email, Name = "FOODY owner", Role = Roles.Owner, Verified = true };
        owner.PasswordHash = Accounts.HashPassword(owner, password);
        db.Accounts.Add(owner);
        await db.SaveChangesAsync();

        var mail = services.GetRequiredService<AccountEmail>();
        if (string.IsNullOrWhiteSpace(initialPassword) && mail.Ready)
        {
            await Accounts.SendActionLinkAsync(owner, AccountActionKind.Reset, db, mail, config);
        }
    }
}
