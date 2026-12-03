using System.Text.Json.Nodes;

namespace Foody;

public sealed record CartInput(string MenuId, int Qty, JsonObject Config);

public sealed record OrderInput(
    Guid ClientRequestId,
    string Name,
    string Phone,
    string Channel,
    string? Table,
    string? Address,
    double? Latitude,
    double? Longitude,
    string Payment,
    List<CartInput> Items,
    string? BillingFirstName = null,
    string? BillingLastName = null,
    string? BillingAddress = null,
    string? BillingCity = null);

public static class OrderViews
{
    /// <summary>The order as the customer and owner apps see it.</summary>
    public static object Ticket(FoodOrder o) => Ticket(o, null);

    public static object Ticket(FoodOrder o, Review? review) => new
    {
        o.Id,
        o.Number,
        o.AccountId,
        o.Customer,
        o.Phone,
        o.Channel,
        o.Table,
        o.Address,
        o.Latitude,
        o.Longitude,
        o.Payment,
        o.PaymentStatus,
        o.Status,
        o.Subtotal,
        o.Discount,
        o.Refund,
        o.DeliveryFee,
        o.Total,
        items = JsonNode.Parse(o.Items),
        o.CreatedAt,
        o.UpdatedAt,
        o.PaidAt,
        o.PaymentDueAt,
        canReview = o.Status == OrderStatus.Completed,
        review = review is null ? null : ReviewViews.ForCustomer(review),
    };
}
