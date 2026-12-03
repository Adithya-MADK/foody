using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Foody;

/// <summary>
/// Authenticates a request from either the HttpOnly session cookie (web) or a
/// bearer token (mobile). Only a SHA-256 hash of each token is stored.
/// </summary>
public sealed class AccountAuth(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    FoodyDb db) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "Account";

    private static readonly Regex TokenFormat = new("^[A-Za-z0-9_-]{43}$", RegexOptions.Compiled);

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        var usesBearer = header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase);
        var token = usesBearer ? header[7..] : Request.Cookies[Accounts.Cookie];

        if (string.IsNullOrWhiteSpace(token))
        {
            return AuthenticateResult.NoResult();
        }
        if (!TokenFormat.IsMatch(token))
        {
            return AuthenticateResult.Fail("Invalid session.");
        }

        var hash = Accounts.Hash(token);
        var session = await db.Sessions.AsNoTracking()
            .SingleOrDefaultAsync(s => s.TokenHash == hash && s.ExpiresAt > DateTime.UtcNow);
        if (session is null)
        {
            return AuthenticateResult.Fail("Session expired.");
        }

        var account = await db.Accounts.AsNoTracking()
            .SingleOrDefaultAsync(a => a.Id == session.AccountId && !a.Deleted && a.Verified);
        if (account is null || account.IsSuspended)
        {
            return AuthenticateResult.Fail("Session unavailable.");
        }

        Context.Items["SessionId"] = session.Id;
        Context.Items["SessionCsrf"] = session.Csrf;
        Context.Items["CookieAuth"] = !usesBearer;

        Claim[] claims =
        [
            new(ClaimTypes.NameIdentifier, account.Id.ToString()),
            new(ClaimTypes.Name, account.Name),
            new(ClaimTypes.Email, account.Email),
            new(ClaimTypes.Role, account.Role),
        ];
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, SchemeName));
        return AuthenticateResult.Success(new AuthenticationTicket(principal, SchemeName));
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Response.WriteAsJsonAsync(new { error = "Please sign in to continue." });
    }

    protected override Task HandleForbiddenAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status403Forbidden;
        return Response.WriteAsJsonAsync(new { error = "You do not have access to this account or action." });
    }
}
