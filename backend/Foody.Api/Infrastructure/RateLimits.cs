using System.Threading.RateLimiting;

namespace Foody;

public static class RateLimits
{
    public const string Login = "login";
    public const string Orders = "orders";

    /// <summary>
    /// Per-IP limits: 20 sign-in requests per minute per endpoint, and 30 order
    /// requests per minute.
    /// </summary>
    public static IServiceCollection AddFoodyRateLimits(this IServiceCollection services)
    {
        return services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

            options.AddPolicy(Login, ctx => RateLimitPartition.GetFixedWindowLimiter(
                ClientIp(ctx) + ctx.Request.Path,
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));

            options.AddPolicy(Orders, ctx => RateLimitPartition.GetFixedWindowLimiter(
                ClientIp(ctx),
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        });
    }

    private static string ClientIp(HttpContext ctx) => ctx.Connection.RemoteIpAddress?.ToString() ?? "local";
}
