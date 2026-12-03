namespace Foody;

/// <summary>
/// A customer's review of one completed order. Food, service and the restaurant
/// are each rated from 1 to 5 stars.
/// </summary>
public sealed class Review
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public Guid AccountId { get; set; }

    /// <summary>First name only, shown publicly next to the review.</summary>
    public string DisplayName { get; set; } = "";

    public int FoodRating { get; set; }
    public int ServiceRating { get; set; }
    public int RestaurantRating { get; set; }
    public string Comment { get; set; } = "";

    /// <summary>The owner can hide abusive reviews from the public list.</summary>
    public bool Hidden { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
