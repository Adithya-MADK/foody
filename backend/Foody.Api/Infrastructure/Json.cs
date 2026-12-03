using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Foody;

/// <summary>
/// Small helpers for reading values out of loosely typed JSON request bodies.
/// </summary>
public static class Json
{
    public static string S(JsonNode? node, string fallback = "") =>
        node?.GetValue<string>() ?? fallback;

    /// <summary>
    /// Reads a number. Works both for parsed request bodies and for nodes built
    /// in code from an int or double (which GetValue&lt;decimal&gt; alone rejects).
    /// </summary>
    public static decimal D(JsonNode? node, decimal fallback = 0)
    {
        if (node is null)
        {
            return fallback;
        }
        if (node is JsonValue value && value.TryGetValue<decimal>(out var number))
        {
            return number;
        }
        if (node.GetValueKind() == JsonValueKind.Number)
        {
            return decimal.Parse(node.ToJsonString(), NumberStyles.Float, CultureInfo.InvariantCulture);
        }
        throw new FormatException("Expected a number.");
    }

    public static bool B(JsonNode? node, bool fallback = false) =>
        node is null ? fallback : node.GetValue<bool>();

    public static JsonObject O(JsonNode? node) => node?.AsObject() ?? new();

    public static JsonArray A(JsonNode? node) => node?.AsArray() ?? new();

    /// <summary>Trims a string to at most <paramref name="max"/> characters.</summary>
    public static string Limit(string value, int max) =>
        value.Length <= max ? value : value[..max];
}

/// <summary>
/// A business rule was broken. The message is safe to show to the customer
/// and is returned as HTTP 400.
/// </summary>
public sealed class RuleException(string message) : Exception(message);
