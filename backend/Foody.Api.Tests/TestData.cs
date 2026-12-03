using System.Security.Claims;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Foody.Tests;

/// <summary>Shared setup: the real catalog, and a fresh SQLite database per test.</summary>
public static class TestData
{
    private static readonly Lazy<JsonObject> CatalogJson = new(() =>
        JsonNode.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "catalog.json")))!.AsObject());

    public static Pricing Pricing() => new(new CatalogData(CatalogJson.Value.DeepClone().AsObject()));

    /// <summary>A meal from the real catalog, e.g. "burger".</summary>
    public static JsonObject Meal(string id) =>
        CatalogJson.Value["menu"]!.AsArray().Single(m => Json.S(m!["id"]) == id)!.DeepClone().AsObject();

    /// <summary>
    /// A new in-memory SQLite database with the FOODY schema. It lives as long
    /// as the returned context (and its open connection).
    /// </summary>
    public static FoodyDb NewDatabase()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        connection.Open();

        var options = new DbContextOptionsBuilder<FoodyDb>().UseSqlite(connection).Options;
        var db = new FoodyDb(options);
        db.Database.EnsureCreated();
        return db;
    }

    /// <summary>An open kitchen in Colombo with burgers on the menu and plenty of stock.</summary>
    public static async Task SeedKitchenAsync(FoodyDb db)
    {
        db.Settings.Add(new ShopSettings
        {
            Open = true,
            LocationConfigured = true,
            Latitude = 6.9271,
            Longitude = 79.8612,
            RadiusKm = 15,
            DeliveryFee = 250,
            CurryAvailability = "{}",
        });

        db.Menu.Add(new MenuEntry { Id = "burger", Data = Meal("burger").ToJsonString() });

        var expires = Foody.Pricing.Today.AddDays(5);
        db.Stock.AddRange(
            new Ingredient { Id = "chicken", Name = "Fresh chicken", Unit = "kg", Qty = 5, Expires = expires },
            new Ingredient { Id = "buns", Name = "Burger buns", Unit = "pcs", Qty = 10, Expires = expires },
            new Ingredient { Id = "lettuce", Name = "Fresh greens", Unit = "kg", Qty = 2, Expires = expires },
            new Ingredient { Id = "tomato", Name = "Tomatoes", Unit = "kg", Qty = 2, Expires = expires },
            new Ingredient { Id = "sauce", Name = "House sauce", Unit = "L", Qty = 1, Expires = expires },
            new Ingredient { Id = "cheese", Name = "Cheese", Unit = "kg", Qty = 1, Expires = expires });

        await db.SaveChangesAsync();
    }

    /// <summary>A verified customer with a real password hash.</summary>
    public static async Task<CustomerAccount> AddCustomerAsync(FoodyDb db, string email = "nimal@example.com", string password = "correct horse battery")
    {
        var account = new CustomerAccount { Email = email, Name = "Nimal Perera", Verified = true };
        account.PasswordHash = Accounts.HashPassword(account, password);
        db.Accounts.Add(account);
        await db.SaveChangesAsync();
        return account;
    }

    /// <summary>An HTTP context signed in as the given account.</summary>
    public static HttpContext SignedIn(CustomerAccount account)
    {
        Claim[] claims =
        [
            new(ClaimTypes.NameIdentifier, account.Id.ToString()),
            new(ClaimTypes.Role, account.Role),
        ];
        return new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test")) };
    }

    /// <summary>Card payments are switched off, as in local development.</summary>
    public static PayHereGateway CardPaymentsOff() =>
        new(new ConfigurationBuilder().AddInMemoryCollection().Build());

    public static OrderInput TakeawayBurger(Guid? requestId = null, int qty = 1) => new(
        ClientRequestId: requestId ?? Guid.NewGuid(),
        Name: "Nimal",
        Phone: "0771234567",
        Channel: "Takeaway",
        Table: null,
        Address: null,
        Latitude: null,
        Longitude: null,
        Payment: "Cash",
        Items: [new CartInput("burger", qty, new JsonObject { ["size"] = "Small" })]);

    /// <summary>The HTTP status code an endpoint result would send.</summary>
    public static int? StatusOf(IResult result) => (result as IStatusCodeHttpResult)?.StatusCode;
}
