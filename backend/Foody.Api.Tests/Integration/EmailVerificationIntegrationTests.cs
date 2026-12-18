using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Foody.Tests.Integration;

public class EmailVerificationIntegrationTests(FoodyApp app) : IntegrationTest(app)
{
    private const string Email = "sunil@example.com";

    [Fact]
    public async Task New_customer_can_sign_in_only_after_using_the_emailed_link()
    {
        var visitor = App.NewClient();
        await ReadAsync(await RegisterAsync(visitor));
        Assert.Equal(HttpStatusCode.Unauthorized, (await LoginAsync(visitor, Email)).StatusCode);

        var mail = Assert.Single(App.Mailbox.To(Email));
        Assert.Contains("https://localhost/?action=verify&token=", mail.Body);
        await ReadAsync(await VerifyAsync(visitor, mail.Token("verify")));

        var customer = await SignInAsync(Email);
        var me = await ReadAsync(await customer.GetAsync("/api/account/me"));
        Assert.Equal(Email, (string)me["user"]!["email"]!);
        Assert.Equal(Roles.Customer, (string)me["user"]!["role"]!);
    }

    [Fact]
    public async Task Verification_link_works_only_once()
    {
        var visitor = App.NewClient();
        await ReadAsync(await RegisterAsync(visitor));
        var token = App.Mailbox.To(Email).Single().Token("verify");
        await ReadAsync(await VerifyAsync(visitor, token));

        var error = await ErrorAsync(await VerifyAsync(visitor, token, "attacker password"), HttpStatusCode.BadRequest);

        Assert.Contains("invalid or expired", error);
        Assert.Equal(HttpStatusCode.OK, (await LoginAsync(visitor, Email)).StatusCode); // password unchanged
    }

    [Fact]
    public async Task Expired_verification_link_is_refused()
    {
        var visitor = App.NewClient();
        await ReadAsync(await RegisterAsync(visitor));
        var token = App.Mailbox.To(Email).Single().Token("verify");
        var justExpired = DateTime.UtcNow.AddSeconds(-1);
        await App.DbAsync(db => db.Actions.ExecuteUpdateAsync(s => s.SetProperty(a => a.ExpiresAt, justExpired)));

        var error = await ErrorAsync(await VerifyAsync(visitor, token), HttpStatusCode.BadRequest);

        Assert.Contains("invalid or expired", error);
        Assert.False((await AccountAsync()).Verified);
    }

    [Fact]
    public async Task Asking_for_a_new_link_cancels_the_older_one()
    {
        var visitor = App.NewClient();
        await ReadAsync(await RegisterAsync(visitor));
        await ReadAsync(await RegisterAsync(visitor));
        var tokens = App.Mailbox.To(Email).Select(m => m.Token("verify")).ToList();
        Assert.Equal(2, tokens.Count);

        Assert.Equal(HttpStatusCode.BadRequest, (await VerifyAsync(visitor, tokens[0])).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(visitor, tokens[1])).StatusCode);
    }

    [Fact]
    public async Task Registration_cannot_choose_a_role_or_password_or_reveal_existing_accounts()
    {
        const string attackerPassword = "attacker password";
        var visitor = App.NewClient();

        var forNew = await ReadAsync(await visitor.PostAsJsonAsync("/api/auth/register",
            new { email = Email, name = "Sunil", role = Roles.Owner, password = attackerPassword, verified = true }));
        var forExisting = await ReadAsync(await RegisterAsync(visitor, OwnerEmail));

        Assert.Equal((string)forNew["message"]!, (string)forExisting["message"]!);
        Assert.Empty(App.Mailbox.To(OwnerEmail));
        Assert.Equal(HttpStatusCode.Unauthorized, (await LoginAsync(visitor, Email, attackerPassword)).StatusCode);
        var account = await AccountAsync();
        Assert.Equal(Roles.Customer, account.Role);
        Assert.False(account.Verified);
    }

    private static Task<HttpResponseMessage> RegisterAsync(HttpClient client, string email = Email) =>
        client.PostAsJsonAsync("/api/auth/register", new { email, name = "Sunil" });

    private static Task<HttpResponseMessage> VerifyAsync(HttpClient client, string token, string password = Password) =>
        client.PostAsJsonAsync("/api/auth/verify", new { token, password });

    private Task<CustomerAccount> AccountAsync() => App.DbAsync(db => db.Accounts.SingleAsync(a => a.Email == Email));
}
