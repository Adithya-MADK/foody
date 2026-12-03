using System.Net.Mail;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Foody;

public static class AccountActionKind
{
    public const string Verify = "Verify";
    public const string Reset = "Reset";
}

/// <summary>Shared account helpers: tokens, password hashing, sessions and email links.</summary>
public static class Accounts
{
    public const string Cookie = "foody_session";

    private static readonly PasswordHasher<CustomerAccount> Hasher =
        new(Options.Create(new PasswordHasherOptions { IterationCount = 210_000 }));

    /// <summary>A random 256-bit, URL-safe token.</summary>
    public static string RandomToken() =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');

    public static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    public static string HashPassword(CustomerAccount account, string password) =>
        Hasher.HashPassword(account, password);

    public static bool ValidPassword(CustomerAccount account, string password)
    {
        if (password.Length > 128 || string.IsNullOrEmpty(account.PasswordHash))
        {
            return false;
        }

        try
        {
            return Hasher.VerifyHashedPassword(account, account.PasswordHash, password) != PasswordVerificationResult.Failed;
        }
        catch (FormatException)
        {
            return false;
        }
    }

    /// <summary>The signed-in account's id.</summary>
    public static Guid Id(HttpContext ctx) =>
        Guid.Parse(ctx.User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public static string NormalizeEmail(string value)
    {
        value = value.Trim().ToLowerInvariant();
        if (value.Length > 254 || !MailAddress.TryCreate(value, out var email) || email.Address != value)
        {
            throw new RuleException("Enter a valid email address.");
        }
        return value;
    }

    public static void CheckPassword(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length is < 12 or > 128)
        {
            throw new RuleException("Use a password with 12–128 characters.");
        }
    }

    public static string BaseUrl(IConfiguration config)
    {
        var value = config["Public:Url"]?.TrimEnd('/') ?? "";
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme is not ("https" or "http"))
        {
            throw new RuleException("The restaurant's public address is not configured.");
        }
        return value;
    }

    /// <summary>The account fields the client is allowed to see.</summary>
    public static object Public(CustomerAccount a) => new
    {
        a.Id,
        a.Name,
        a.Email,
        a.Phone,
        a.Role,
        favorites = JsonNode.Parse(a.Favorites),
    };

    /// <summary>
    /// Starts a new session. Web gets an HttpOnly cookie; mobile gets a bearer
    /// token to keep in secure storage. Only the 5 newest sessions are kept.
    /// </summary>
    public static async Task<IResult> StartSessionAsync(CustomerAccount account, string client, HttpContext ctx, FoodyDb db)
    {
        var isMobile = client == "mobile";
        var token = RandomToken();
        var session = new AccountSession
        {
            AccountId = account.Id,
            TokenHash = Hash(token),
            Csrf = RandomToken(),
            ExpiresAt = DateTime.UtcNow.AddDays(isMobile ? 30 : 7),
        };

        var oldSessions = await db.Sessions
            .Where(s => s.AccountId == account.Id)
            .OrderByDescending(s => s.CreatedAt)
            .Skip(5)
            .ToListAsync();
        db.Sessions.RemoveRange(oldSessions);
        db.Sessions.Add(session);
        db.Audit.Add(new SecurityAudit { AccountId = account.Id, Kind = "SignIn" });
        await db.SaveChangesAsync();

        if (!isMobile)
        {
            var isDevelopment = ctx.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment();
            ctx.Response.Cookies.Append(Cookie, token, new CookieOptions
            {
                HttpOnly = true,
                Secure = ctx.Request.IsHttps || !isDevelopment,
                SameSite = SameSiteMode.Lax,
                Path = "/",
                Expires = session.ExpiresAt,
            });
        }

        return Results.Ok(new
        {
            user = Public(account),
            csrf = session.Csrf,
            accessToken = isMobile ? token : null,
            expiresAt = session.ExpiresAt,
        });
    }

    /// <summary>Emails a one-time verify or reset link. Older unused links stop working.</summary>
    public static async Task SendActionLinkAsync(CustomerAccount account, string kind, FoodyDb db, AccountEmail mail, IConfiguration config)
    {
        var token = RandomToken();

        var previous = await db.Actions
            .Where(a => a.AccountId == account.Id && a.Kind == kind && a.UsedAt == null)
            .ToListAsync();
        foreach (var link in previous)
        {
            link.UsedAt = DateTime.UtcNow;
        }

        db.Actions.Add(new AccountAction
        {
            AccountId = account.Id,
            Kind = kind,
            TokenHash = Hash(token),
            ExpiresAt = DateTime.UtcNow.AddMinutes(kind == AccountActionKind.Verify ? 60 : 30),
        });
        await db.SaveChangesAsync();

        var subject = kind == AccountActionKind.Verify ? "Verify your FOODY email" : "Reset your FOODY password";
        var url = $"{BaseUrl(config)}/?action={kind.ToLowerInvariant()}&token={Uri.EscapeDataString(token)}";
        await mail.Send(account.Email, subject, url);
    }

    /// <summary>
    /// Removes a customer's personal details and signs them out everywhere.
    /// Orders are kept for the restaurant's accounts, without contact details.
    /// Used when a customer deletes their account and when the owner bans one.
    /// </summary>
    public static async Task AnonymizeAsync(CustomerAccount account, FoodyDb db)
    {
        account.Deleted = true;
        account.Verified = false;
        account.Email = account.Id + "@deleted.invalid";
        account.Name = "Deleted customer";
        account.Phone = "";
        account.PasswordHash = HashPassword(account, RandomToken());
        account.Favorites = "[]";

        db.Sessions.RemoveRange(await db.Sessions.Where(s => s.AccountId == account.Id).ToListAsync());
        db.Actions.RemoveRange(await db.Actions.Where(a => a.AccountId == account.Id).ToListAsync());
        db.Addresses.RemoveRange(await db.Addresses.Where(a => a.AccountId == account.Id).ToListAsync());

        foreach (var order in await db.Orders.Where(o => o.AccountId == account.Id).ToListAsync())
        {
            order.Customer = "Deleted customer";
            order.Phone = "";
            order.Address = "";
            order.Latitude = null;
            order.Longitude = null;
            order.BillingFirstName = "";
            order.BillingLastName = "";
            order.BillingAddress = "";
            order.BillingCity = "";
        }

        foreach (var review in await db.Reviews.Where(r => r.AccountId == account.Id).ToListAsync())
        {
            review.DisplayName = "Former customer";
        }
    }

    /// <summary>Signs the account out of every device.</summary>
    public static async Task RevokeSessionsAsync(Guid accountId, FoodyDb db) =>
        db.Sessions.RemoveRange(await db.Sessions.Where(s => s.AccountId == accountId).ToListAsync());
}
