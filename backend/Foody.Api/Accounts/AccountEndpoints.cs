using System.Data;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Foody;

public static class AccountEndpoints
{
    private static readonly Regex SriLankanMobile = new(@"^(?:\+94|0)7[0-9]{8}$", RegexOptions.Compiled);

    public static void MapAccountEndpoints(this WebApplication app)
    {
        var auth = app.MapGroup("/api/auth").RequireRateLimiting(RateLimits.Login);
        auth.MapPost("/register", Register);
        auth.MapPost("/verify", Verify);
        auth.MapPost("/login", Login);
        auth.MapPost("/forgot-password", ForgotPassword);
        auth.MapPost("/reset-password", ResetPassword);

        var me = app.MapGroup("/api/account").RequireAuthorization();
        me.MapGet("/me", GetMe);
        me.MapPut("/me", UpdateMe);
        me.MapDelete("/me", DeleteMe);
        me.MapPost("/logout", Logout);
        me.MapPost("/password", ChangePassword);
        me.MapGet("/orders", MyOrders);
        me.MapGet("/addresses", MyAddresses);
        me.MapPost("/addresses", AddAddress);
        me.MapDelete("/addresses/{id:guid}", DeleteAddress);
    }

    private static async Task<IResult> Register(JsonObject body, FoodyDb db, AccountEmail mail, IConfiguration config)
    {
        if (!mail.Ready)
        {
            return Results.Json(new { error = "Account registration is temporarily unavailable. Please contact the restaurant." }, statusCode: 503);
        }

        var email = Accounts.NormalizeEmail(Json.S(body["email"]));
        var name = Json.S(body["name"]).Trim();
        if (name.Length is < 1 or > 80)
        {
            throw new RuleException("Enter your name.");
        }

        // The reply is the same in every case, so nobody can find out which emails have accounts.
        var reply = Results.Ok(new { message = "If this email can be registered, a verification link has been sent. Check your inbox." });

        if (await Moderation.IsEmailBlockedAsync(email, db))
        {
            return reply;
        }

        var existing = await db.Accounts.SingleOrDefaultAsync(a => a.Email == email);
        if (existing is null)
        {
            var account = new CustomerAccount { Email = email, Name = name };
            account.PasswordHash = Accounts.HashPassword(account, Accounts.RandomToken());
            db.Accounts.Add(account);
            await db.SaveChangesAsync();
            await Accounts.SendActionLinkAsync(account, AccountActionKind.Verify, db, mail, config);
        }
        else if (!existing.Verified && !existing.Deleted)
        {
            await Accounts.SendActionLinkAsync(existing, AccountActionKind.Verify, db, mail, config);
        }

        return reply;
    }

    private static async Task<IResult> Verify(JsonObject body, FoodyDb db)
    {
        var hash = Accounts.Hash(Json.S(body["token"]));
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        var action = await FindValidActionAsync(hash, AccountActionKind.Verify, db)
            ?? throw new RuleException("This verification link is invalid or expired.");
        var account = await db.Accounts.SingleAsync(a => a.Id == action.AccountId);
        if (account.Deleted)
        {
            throw new RuleException("This account is unavailable.");
        }

        var password = Json.S(body["password"]);
        Accounts.CheckPassword(password);
        account.PasswordHash = Accounts.HashPassword(account, password);
        account.Verified = true;
        action.UsedAt = DateTime.UtcNow;

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(new { message = "Email verified. You can now sign in." });
    }

    internal static async Task<IResult> Login(JsonObject body, HttpContext ctx, FoodyDb db)
    {
        var email = Accounts.NormalizeEmail(Json.S(body["email"]));
        var password = Json.S(body["password"]);
        var account = await db.Accounts.SingleOrDefaultAsync(a => a.Email == email);

        // Always check a password hash, even for unknown emails, so response time
        // does not reveal whether an account exists.
        var checkedAccount = account ?? new CustomerAccount { PasswordHash = Accounts.HashPassword(new(), Accounts.RandomToken()) };
        var passwordOk = Accounts.ValidPassword(checkedAccount, password);
        var locked = account?.LockedUntil > DateTime.UtcNow;

        if (account is null || account.Deleted || !passwordOk || locked)
        {
            if (account is not null && !account.Deleted && !passwordOk)
            {
                account.FailedLogins++;
                if (account.FailedLogins >= 5)
                {
                    account.LockedUntil = DateTime.UtcNow.AddMinutes(15);
                    account.FailedLogins = 0;
                }
                await db.SaveChangesAsync();
            }

            return Results.Json(new { error = "Email or password is incorrect, or sign-in is temporarily locked." }, statusCode: 401);
        }

        if (!account.Verified)
        {
            throw new RuleException("Verify your email before signing in. Request a new verification link if needed.");
        }
        if (account.IsSuspended)
        {
            return Results.Json(new { error = Moderation.SuspensionMessage(account) }, statusCode: 403);
        }

        account.FailedLogins = 0;
        account.LockedUntil = null;
        return await Accounts.StartSessionAsync(account, Json.S(body["client"], "web"), ctx, db);
    }

    private static async Task<IResult> ForgotPassword(JsonObject body, FoodyDb db, AccountEmail mail, IConfiguration config)
    {
        if (!mail.Ready)
        {
            return Results.Json(new { error = "Account email is temporarily unavailable." }, statusCode: 503);
        }

        var email = Accounts.NormalizeEmail(Json.S(body["email"]));
        var account = await db.Accounts.SingleOrDefaultAsync(a => a.Email == email && !a.Deleted);
        if (account is not null)
        {
            await Accounts.SendActionLinkAsync(account, AccountActionKind.Reset, db, mail, config);
        }

        return Results.Ok(new { message = "If the account exists, a password reset link has been sent." });
    }

    private static async Task<IResult> ResetPassword(JsonObject body, FoodyDb db)
    {
        var password = Json.S(body["password"]);
        Accounts.CheckPassword(password);
        var hash = Accounts.Hash(Json.S(body["token"]));
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        var action = await FindValidActionAsync(hash, AccountActionKind.Reset, db)
            ?? throw new RuleException("This reset link is invalid or expired.");
        var account = await db.Accounts.SingleAsync(a => a.Id == action.AccountId);
        if (account.Deleted)
        {
            throw new RuleException("This account is unavailable.");
        }

        account.PasswordHash = Accounts.HashPassword(account, password);
        account.Verified = true;
        account.LockedUntil = null;
        account.FailedLogins = 0;
        action.UsedAt = DateTime.UtcNow;
        await Accounts.RevokeSessionsAsync(account.Id, db);
        db.Audit.Add(new SecurityAudit { AccountId = account.Id, Kind = "PasswordReset" });

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(new { message = "Password updated. Sign in with your new password." });
    }

    private static async Task<IResult> GetMe(HttpContext ctx, FoodyDb db)
    {
        var account = await db.Accounts.SingleAsync(a => a.Id == Accounts.Id(ctx));
        return Results.Ok(new { user = Accounts.Public(account), csrf = ctx.Items["SessionCsrf"] });
    }

    private static async Task<IResult> UpdateMe(JsonObject body, HttpContext ctx, FoodyDb db)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var account = await db.Accounts.SingleAsync(a => a.Id == Accounts.Id(ctx) && !a.Deleted);

        var name = Json.S(body["name"], account.Name).Trim();
        var phone = Json.S(body["phone"], account.Phone).Replace(" ", "");
        if (name.Length is < 1 or > 80 || (phone != "" && !SriLankanMobile.IsMatch(phone)))
        {
            throw new RuleException("Enter a valid name and Sri Lankan mobile number.");
        }
        account.Name = name;
        account.Phone = phone;

        if (body["favorites"] is JsonArray favorites)
        {
            var ids = favorites.Select(v => Json.S(v)).Distinct().Take(100).ToList();
            if (ids.Any(id => id.Length > 80))
            {
                throw new RuleException("Invalid saved meal.");
            }
            account.Favorites = new JsonArray(ids.Select(id => (JsonNode?)JsonValue.Create(id)).ToArray()).ToJsonString();
        }

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(new { user = Accounts.Public(account) });
    }

    private static async Task<IResult> DeleteMe([FromBody] JsonObject body, HttpContext ctx, FoodyDb db)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var account = await db.Accounts.SingleAsync(a => a.Id == Accounts.Id(ctx));

        if (account.Role != Roles.Customer)
        {
            throw new RuleException("Owner accounts cannot be deleted here.");
        }
        if (!Accounts.ValidPassword(account, Json.S(body["password"])))
        {
            throw new RuleException("Password is incorrect.");
        }
        if (await db.Orders.AnyAsync(o => o.AccountId == account.Id && o.Status != OrderStatus.Completed && o.Status != OrderStatus.Cancelled))
        {
            throw new RuleException("Please wait until your active orders are completed or cancelled.");
        }

        await Accounts.AnonymizeAsync(account, db);
        db.Audit.Add(new SecurityAudit { AccountId = account.Id, Kind = "AccountDeleted" });
        await db.SaveChangesAsync();
        await tx.CommitAsync();

        ctx.Response.Cookies.Delete(Accounts.Cookie, new CookieOptions { Path = "/" });
        return Results.Ok(new { message = "Your account and contact details were deleted. Financial records are retained without your contact details." });
    }

    private static async Task<IResult> Logout(HttpContext ctx, FoodyDb db)
    {
        var session = await db.Sessions.FindAsync((Guid)ctx.Items["SessionId"]!);
        if (session is not null)
        {
            db.Sessions.Remove(session);
        }
        await db.SaveChangesAsync();

        ctx.Response.Cookies.Delete(Accounts.Cookie, new CookieOptions { Path = "/" });
        return Results.Ok(new { message = "Signed out." });
    }

    private static async Task<IResult> ChangePassword(JsonObject body, HttpContext ctx, FoodyDb db)
    {
        var account = await db.Accounts.SingleAsync(a => a.Id == Accounts.Id(ctx));
        if (!Accounts.ValidPassword(account, Json.S(body["currentPassword"])))
        {
            throw new RuleException("Current password is incorrect.");
        }

        var newPassword = Json.S(body["password"]);
        Accounts.CheckPassword(newPassword);
        account.PasswordHash = Accounts.HashPassword(account, newPassword);

        // Sign out every other device, keep this one.
        var currentSession = (Guid)ctx.Items["SessionId"]!;
        db.Sessions.RemoveRange(await db.Sessions
            .Where(s => s.AccountId == account.Id && s.Id != currentSession)
            .ToListAsync());
        db.Audit.Add(new SecurityAudit { AccountId = account.Id, Kind = "PasswordChanged" });

        await db.SaveChangesAsync();
        return Results.Ok(new { message = "Password changed. Other sessions were signed out." });
    }

    private static async Task<IResult> MyOrders(HttpContext ctx, FoodyDb db)
    {
        var accountId = Accounts.Id(ctx);
        var orders = await db.Orders.AsNoTracking()
            .Where(o => o.AccountId == accountId)
            .OrderByDescending(o => o.CreatedAt)
            .Take(100)
            .ToListAsync();

        var orderIds = orders.Select(o => o.Id).ToList();
        var reviewed = await db.Reviews.AsNoTracking()
            .Where(r => orderIds.Contains(r.OrderId))
            .ToDictionaryAsync(r => r.OrderId);

        return Results.Ok(new
        {
            orders = orders.Select(o => OrderViews.Ticket(o, reviewed.GetValueOrDefault(o.Id))),
        });
    }

    private static async Task<IResult> MyAddresses(HttpContext ctx, FoodyDb db)
    {
        var accountId = Accounts.Id(ctx);
        var addresses = await db.Addresses.AsNoTracking().Where(a => a.AccountId == accountId).ToListAsync();
        return Results.Ok(new { addresses });
    }

    private static async Task<IResult> AddAddress(JsonObject body, HttpContext ctx, FoodyDb db)
    {
        var accountId = Accounts.Id(ctx);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        if (!await db.Accounts.AnyAsync(a => a.Id == accountId && !a.Deleted))
        {
            return Results.Unauthorized();
        }
        if (await db.Addresses.CountAsync(a => a.AccountId == accountId) >= 10)
        {
            throw new RuleException("You can save up to 10 addresses.");
        }

        var shop = await db.Settings.SingleAsync();
        var lat = (double)Json.D(body["latitude"]);
        var lng = (double)Json.D(body["longitude"]);
        var address = Json.S(body["address"]).Trim();
        var label = Json.S(body["label"], "Home").Trim();

        var valid = shop.LocationConfigured
            && Math.Abs(lat) <= 90
            && Math.Abs(lng) <= 180
            && Pricing.Distance(lat, lng, shop) <= shop.RadiusKm
            && address.Length is >= 3 and <= 400
            && label.Length is >= 1 and <= 40;
        if (!valid)
        {
            throw new RuleException($"Choose a complete address and a pin within our {shop.RadiusKm:0.#} km delivery area.");
        }

        var saved = new SavedAddress { AccountId = accountId, Address = address, Label = label, Latitude = lat, Longitude = lng };
        db.Addresses.Add(saved);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(saved);
    }

    private static async Task<IResult> DeleteAddress(Guid id, HttpContext ctx, FoodyDb db)
    {
        var accountId = Accounts.Id(ctx);
        var address = await db.Addresses.SingleOrDefaultAsync(a => a.Id == id && a.AccountId == accountId);
        if (address is null)
        {
            return Results.NotFound();
        }

        db.Addresses.Remove(address);
        await db.SaveChangesAsync();
        return Results.Ok(new { message = "Address removed." });
    }

    private static Task<AccountAction?> FindValidActionAsync(string tokenHash, string kind, FoodyDb db) =>
        db.Actions.SingleOrDefaultAsync(a =>
            a.TokenHash == tokenHash && a.Kind == kind && a.UsedAt == null && a.ExpiresAt > DateTime.UtcNow);
}
