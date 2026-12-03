using System.Data;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;

namespace Foody;

public static class ReviewViews
{
    public static object ForCustomer(Review r) => new
    {
        r.Id,
        r.OrderId,
        food = r.FoodRating,
        service = r.ServiceRating,
        restaurant = r.RestaurantRating,
        r.Comment,
        r.Hidden,
        r.CreatedAt,
        r.UpdatedAt,
    };

    public static object ForPublic(Review r) => new
    {
        r.Id,
        name = r.DisplayName,
        food = r.FoodRating,
        service = r.ServiceRating,
        restaurant = r.RestaurantRating,
        r.Comment,
        r.CreatedAt,
    };
}

/// <summary>
/// Customers review completed orders (food, service and restaurant, 1–5 stars).
/// Everyone can read visible reviews; the owner can hide abusive ones.
/// </summary>
public static class ReviewEndpoints
{
    private const int MaxCommentLength = 500;

    public static void MapReviewEndpoints(this WebApplication app, RouteGroupBuilder owner)
    {
        app.MapGet("/api/reviews", GetPublicReviews);
        app.MapPost("/api/orders/{id:guid}/review", SaveReview)
            .RequireAuthorization()
            .RequireRateLimiting(RateLimits.Orders);

        owner.MapGet("/reviews", GetAllReviews);
        owner.MapPost("/reviews/{id:guid}/hidden", SetHidden);
    }

    private static async Task<IResult> GetPublicReviews(FoodyDb db, int? take)
    {
        var visible = db.Reviews.AsNoTracking().Where(r => !r.Hidden);
        var count = await visible.CountAsync();

        var latest = await visible
            .OrderByDescending(r => r.CreatedAt)
            .Take(Math.Clamp(take ?? 20, 1, 50))
            .ToListAsync();

        return Results.Ok(new
        {
            count,
            averages = new
            {
                food = await AverageAsync(visible.Select(r => r.FoodRating)),
                service = await AverageAsync(visible.Select(r => r.ServiceRating)),
                restaurant = await AverageAsync(visible.Select(r => r.RestaurantRating)),
            },
            reviews = latest.Select(ReviewViews.ForPublic),
        });
    }

    /// <summary>Creates the review for an order, or updates it if it already exists.</summary>
    internal static async Task<IResult> SaveReview(Guid id, JsonObject body, HttpContext ctx, FoodyDb db)
    {
        var accountId = Accounts.Id(ctx);
        var food = Rating(body["food"]);
        var service = Rating(body["service"]);
        var restaurant = Rating(body["restaurant"]);
        var comment = Json.S(body["comment"]).Trim();
        if (comment.Length > MaxCommentLength)
        {
            throw new RuleException($"Keep your comment under {MaxCommentLength} characters.");
        }

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        var order = await db.Orders.AsNoTracking().SingleOrDefaultAsync(o => o.Id == id && o.AccountId == accountId);
        if (order is null)
        {
            return Results.NotFound();
        }
        if (order.Status != OrderStatus.Completed)
        {
            throw new RuleException("You can review an order after it is completed.");
        }

        var account = await db.Accounts.SingleAsync(a => a.Id == accountId);
        var review = await db.Reviews.SingleOrDefaultAsync(r => r.OrderId == id);
        if (review is null)
        {
            review = new Review { OrderId = id, AccountId = accountId };
            db.Reviews.Add(review);
        }

        review.DisplayName = FirstName(account.Name);
        review.FoodRating = food;
        review.ServiceRating = service;
        review.RestaurantRating = restaurant;
        review.Comment = comment;
        review.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(ReviewViews.ForCustomer(review));
    }

    private static async Task<IResult> GetAllReviews(FoodyDb db)
    {
        var reviews = await db.Reviews.AsNoTracking()
            .OrderByDescending(r => r.CreatedAt)
            .Take(300)
            .Join(db.Orders, r => r.OrderId, o => o.Id, (r, o) => new
            {
                r.Id,
                r.OrderId,
                orderNumber = o.Number,
                r.AccountId,
                name = r.DisplayName,
                food = r.FoodRating,
                service = r.ServiceRating,
                restaurant = r.RestaurantRating,
                r.Comment,
                r.Hidden,
                r.CreatedAt,
            })
            .ToListAsync();

        return Results.Ok(new { reviews });
    }

    private static async Task<IResult> SetHidden(Guid id, JsonObject body, HttpContext ctx, FoodyDb db)
    {
        var review = await db.Reviews.FindAsync(id);
        if (review is null)
        {
            return Results.NotFound();
        }

        review.Hidden = Json.B(body["hidden"]);
        db.Audit.Add(new SecurityAudit
        {
            AccountId = Accounts.Id(ctx),
            Kind = review.Hidden ? "ReviewHidden" : "ReviewShown",
            Reference = review.Id.ToString(),
        });
        await db.SaveChangesAsync();
        return Results.Ok(ReviewViews.ForCustomer(review));
    }

    private static int Rating(JsonNode? node)
    {
        var value = Json.D(node);
        if (value is < 1 or > 5 || value != decimal.Truncate(value))
        {
            throw new RuleException("Give food, service and the restaurant 1 to 5 stars each.");
        }
        return (int)value;
    }

    private static string FirstName(string name)
    {
        var first = name.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "Customer";
        return Json.Limit(first, 40);
    }

    private static async Task<double?> AverageAsync(IQueryable<int> ratings) =>
        await ratings.AnyAsync() ? Math.Round(await ratings.AverageAsync(), 1) : null;
}
