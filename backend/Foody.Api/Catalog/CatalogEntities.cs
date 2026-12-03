namespace Foody;

/// <summary>A menu item. Its full definition (sizes, prices, recipe) is stored as JSON.</summary>
public sealed class MenuEntry
{
    public string Id { get; set; } = "";
    public string Data { get; set; } = "{}";
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>A stock ingredient in the kitchen.</summary>
public sealed class Ingredient
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    public string Emoji { get; set; } = "";
    public string Unit { get; set; } = "kg";
    public decimal Qty { get; set; }
    public decimal Min { get; set; }
    public decimal Cost { get; set; }
    public DateOnly Expires { get; set; }
}

/// <summary>Every change to stock is recorded as a movement for auditing.</summary>
public sealed class StockMovement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string IngredientId { get; set; } = "";
    public string Kind { get; set; } = "";
    public decimal Qty { get; set; }
    public string Note { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>Restaurant-wide settings. There is always exactly one row.</summary>
public sealed class ShopSettings
{
    public int Id { get; set; } = 1;
    public bool Open { get; set; }
    public bool LocationConfigured { get; set; }
    public string Name { get; set; } = "FOODY";
    public string Address { get; set; } = "Colombo, Sri Lanka";
    public double Latitude { get; set; } = 6.9271;
    public double Longitude { get; set; } = 79.8612;
    public double RadiusKm { get; set; } = 15;
    public decimal DeliveryFee { get; set; } = 250;
    public string CurryAvailability { get; set; } = "{}";
}
