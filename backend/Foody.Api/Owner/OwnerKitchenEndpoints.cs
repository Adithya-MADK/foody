using System.Data;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;

namespace Foody;

/// <summary>Owner dashboard: stock, shop settings, menu and food photos.</summary>
public static class OwnerKitchenEndpoints
{
    private const long MaxPhotoBytes = 8 * 1024 * 1024;

    public static RouteGroupBuilder MapOwnerKitchenEndpoints(this RouteGroupBuilder owner)
    {
        owner.MapPost("/stock/{id}/adjust", AdjustStock);
        owner.MapPut("/settings", UpdateSettings);
        owner.MapPost("/menu", (JsonObject body, MenuService menu) => menu.SaveAsync(null, body));
        owner.MapPut("/menu/{id}", (string id, JsonObject body, MenuService menu) => menu.SaveAsync(id, body));
        owner.MapPost("/photos", UploadPhoto).DisableAntiforgery();
        return owner;
    }

    private static async Task<IResult> AdjustStock(string id, JsonObject body, FoodyDb db)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var stock = await db.Stock.FindAsync(id);
        if (stock is null)
        {
            return Results.NotFound();
        }

        var kind = Json.S(body["kind"]);
        var qty = Json.D(body["qty"]);
        if (qty <= 0 || qty > 100000 || kind is not ("Receive" or "Use" or "Waste"))
        {
            throw new RuleException("Enter a valid adjustment and positive quantity.");
        }
        if (stock.Unit == "pcs" && qty != decimal.Truncate(qty))
        {
            throw new RuleException("Use whole numbers for pieces.");
        }

        if (kind == "Receive")
        {
            if (!DateOnly.TryParse(Json.S(body["expires"]), out var expiry) || expiry < Pricing.Today)
            {
                throw new RuleException("Choose a valid expiry date.");
            }
            if (stock.Qty > 0 && stock.Expires != expiry)
            {
                throw new RuleException("This inventory tracks one expiry per ingredient. Clear the old batch before changing expiry.");
            }

            stock.Expires = expiry;
            stock.Qty += qty;
        }
        else
        {
            if (stock.Qty < qty)
            {
                throw new RuleException("Adjustment exceeds stock on hand.");
            }
            stock.Qty -= qty;
        }

        db.Movements.Add(new StockMovement
        {
            IngredientId = id,
            Kind = kind,
            Qty = kind == "Receive" ? qty : -qty,
            Note = Json.Limit(Json.S(body["note"]), 200),
        });

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(stock);
    }

    private static async Task<IResult> UpdateSettings(JsonObject body, FoodyDb db, CatalogData catalog)
    {
        var shop = await db.Settings.SingleAsync();

        if (body["name"] is not null)
        {
            shop.Name = Json.Limit(Json.S(body["name"]), 80);
        }
        if (body["address"] is not null)
        {
            shop.Address = Json.Limit(Json.S(body["address"]), 400);
        }
        if (body["latitude"] is not null)
        {
            var lat = Json.D(body["latitude"]);
            if (lat is < -90 or > 90)
            {
                throw new RuleException("Invalid kitchen latitude.");
            }
            shop.Latitude = (double)lat;
        }
        if (body["longitude"] is not null)
        {
            var lng = Json.D(body["longitude"]);
            if (lng is < -180 or > 180)
            {
                throw new RuleException("Invalid kitchen longitude.");
            }
            shop.Longitude = (double)lng;
        }
        if (body["latitude"] is not null && body["longitude"] is not null)
        {
            shop.LocationConfigured = true;
        }
        if (body["open"] is not null)
        {
            var open = Json.B(body["open"]);
            if (open && !shop.LocationConfigured)
            {
                throw new RuleException("Set the kitchen map location before accepting orders.");
            }
            shop.Open = open;
        }
        if (body["deliveryFee"] is not null)
        {
            var fee = Json.D(body["deliveryFee"]);
            if (fee is < 0 or > 10000 || fee != decimal.Truncate(fee))
            {
                throw new RuleException("Invalid delivery fee.");
            }
            shop.DeliveryFee = fee;
        }
        if (body["curryAvailability"] is JsonObject availability)
        {
            var knownCurries = catalog.Data["curries"]!.AsObject();
            if (availability.Any(c => !knownCurries.ContainsKey(c.Key)))
            {
                throw new RuleException("Unknown curry.");
            }
            shop.CurryAvailability = availability.ToJsonString();
        }

        await db.SaveChangesAsync();
        return Results.Ok(shop);
    }

    /// <summary>
    /// Saves an uploaded food photo. The file type is checked from its first bytes,
    /// not from its name, and it is saved under a random name.
    /// </summary>
    private static async Task<IResult> UploadPhoto(HttpRequest request, IWebHostEnvironment env)
    {
        if (!request.HasFormContentType)
        {
            throw new RuleException("Upload a food image.");
        }

        var form = await request.ReadFormAsync();
        var file = form.Files.GetFile("photo");
        if (file is null || file.Length < 12 || file.Length > MaxPhotoBytes)
        {
            throw new RuleException("Choose a JPG, PNG or WebP file up to 8 MB.");
        }

        using var stream = file.OpenReadStream();
        var header = new byte[12];
        await stream.ReadExactlyAsync(header);

        var extension = ImageExtension(header) ?? throw new RuleException("Only JPG, PNG and WebP food images are supported.");
        var folder = Path.Combine(env.WebRootPath, "uploads");
        Directory.CreateDirectory(folder);
        var name = Guid.NewGuid().ToString("N") + "." + extension;

        await using var output = File.Create(Path.Combine(folder, name));
        await output.WriteAsync(header);
        await stream.CopyToAsync(output);
        return Results.Ok(new { url = "/uploads/" + name });
    }

    private static string? ImageExtension(byte[] header)
    {
        if (header[0] == 0xFF && header[1] == 0xD8)
        {
            return "jpg";
        }
        if (header[0] == 0x89 && header[1] == 'P' && header[2] == 'N' && header[3] == 'G')
        {
            return "png";
        }
        if (Encoding.ASCII.GetString(header, 0, 4) == "RIFF" && Encoding.ASCII.GetString(header, 8, 4) == "WEBP")
        {
            return "webp";
        }
        return null;
    }
}
