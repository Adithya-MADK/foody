using System.Text.Json.Nodes;

namespace Foody;

/// <summary>The starting menu, ingredients, curries and extras from shared/catalog.json.</summary>
public sealed class CatalogData
{
    public JsonObject Data { get; }

    public CatalogData(IWebHostEnvironment env)
    {
        var path = Path.Combine(env.ContentRootPath, "Data", "catalog.json");
        if (!File.Exists(path))
        {
            path = Path.Combine(AppContext.BaseDirectory, "Data", "catalog.json");
        }

        Data = JsonNode.Parse(File.ReadAllText(path))!.AsObject();
    }

    /// <summary>Uses an already loaded catalog (for tests).</summary>
    public CatalogData(JsonObject data)
    {
        Data = data;
    }
}
