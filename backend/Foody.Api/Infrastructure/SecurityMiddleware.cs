using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;

namespace Foody;

public static class SecurityMiddleware
{
    /// <summary>
    /// Adds basic security headers and turns exceptions into JSON error responses.
    /// </summary>
    public static IApplicationBuilder UseFoodyErrorHandling(this WebApplication app)
    {
        return app.Use(async (ctx, next) =>
        {
            ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
            ctx.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";

            try
            {
                await next();
            }
            catch (RuleException e)
            {
                ctx.Response.StatusCode = StatusCodes.Status400BadRequest;
                await ctx.Response.WriteAsJsonAsync(new { error = e.Message });
            }
            catch (Exception e) when (IsBadInput(e) && !IsDatabaseConflict(e) && ctx.Request.Path.StartsWithSegments("/api"))
            {
                app.Logger.LogWarning(e, "Invalid request");
                ctx.Response.StatusCode = StatusCodes.Status400BadRequest;
                await ctx.Response.WriteAsJsonAsync(new { error = "The request contains invalid values." });
            }
            catch (Exception e)
            {
                app.Logger.LogError(e, "Request failed");
                var conflict = IsDatabaseConflict(e);
                ctx.Response.StatusCode = conflict ? StatusCodes.Status409Conflict : StatusCodes.Status500InternalServerError;
                await ctx.Response.WriteAsJsonAsync(new
                {
                    error = conflict
                        ? "Stock or order changed. Retry the same request once."
                        : "The request could not be completed."
                });
            }
        });
    }

    /// <summary>
    /// Rejects state-changing API calls from other origins, and checks the CSRF
    /// token for requests authenticated by the session cookie (web clients).
    /// Mobile clients use a bearer token and are not affected by CSRF.
    /// </summary>
    public static IApplicationBuilder UseFoodyRequestGuards(this WebApplication app)
    {
        var config = app.Configuration;

        return app.Use(async (ctx, next) =>
        {
            if (!ctx.Request.Path.StartsWithSegments("/api"))
            {
                await next();
                return;
            }

            ctx.Response.Headers.CacheControl = "no-store";

            var isReadOnly = ctx.Request.Method is "GET" or "HEAD" or "OPTIONS";
            var isPaymentCallback = ctx.Request.Path.StartsWithSegments("/api/payments/payhere/notify");
            if (isReadOnly || isPaymentCallback)
            {
                await next();
                return;
            }

            var origin = ctx.Request.Headers.Origin.ToString();
            if (origin != "" && !AllowedOrigins(config, ctx).Contains(origin))
            {
                ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                await ctx.Response.WriteAsJsonAsync(new { error = "Request origin is not allowed." });
                return;
            }

            if (ctx.Items["CookieAuth"] is true && !ValidCsrf(ctx))
            {
                ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                await ctx.Response.WriteAsJsonAsync(new { error = "Refresh the page and try again." });
                return;
            }

            await next();
        });
    }

    /// <summary>
    /// Another request changed the same data first. Npgsql wraps the error in an
    /// InvalidOperationException when it considers a retry worthwhile.
    /// </summary>
    private static bool IsDatabaseConflict(Exception e) =>
        e is DbUpdateException or Npgsql.PostgresException
        || (e is InvalidOperationException && e.InnerException is DbUpdateException or Npgsql.PostgresException);

    private static bool IsBadInput(Exception e) =>
        e is System.Text.Json.JsonException or FormatException or InvalidOperationException;

    private static HashSet<string> AllowedOrigins(IConfiguration config, HttpContext ctx)
    {
        var origins = config.GetSection("Cors:Origins").Get<string[]>() ?? [];
        return origins
            .Append(config["Public:Url"]?.TrimEnd('/') ?? "")
            .Append(ctx.Request.Scheme + "://" + ctx.Request.Host)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    private static bool ValidCsrf(HttpContext ctx)
    {
        var sent = ctx.Request.Headers["X-CSRF-Token"].ToString();
        var expected = ctx.Items["SessionCsrf"]?.ToString() ?? "";
        return !string.IsNullOrEmpty(sent)
            && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(sent), Encoding.UTF8.GetBytes(expected));
    }
}
