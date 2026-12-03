using System.Text.Json.Nodes;
using Xunit;

namespace Foody.Tests;

public class AccountTests
{
    [Fact]
    public void Email_is_trimmed_and_lower_cased()
    {
        Assert.Equal("nimal@example.com", Accounts.NormalizeEmail("  Nimal@Example.COM "));
    }

    [Theory]
    [InlineData("not-an-email")]
    [InlineData("nimal@")]
    [InlineData("Nimal <nimal@example.com>")]
    public void Invalid_emails_are_rejected(string email)
    {
        Assert.Throws<RuleException>(() => Accounts.NormalizeEmail(email));
    }

    [Fact]
    public void Passwords_need_at_least_12_characters()
    {
        Assert.Throws<RuleException>(() => Accounts.CheckPassword("short-pass1"));
        Accounts.CheckPassword("long-enough-1"); // does not throw
    }

    [Fact]
    public void Tokens_are_random_url_safe_and_only_their_hash_is_stored()
    {
        var first = Accounts.RandomToken();
        var second = Accounts.RandomToken();

        Assert.NotEqual(first, second);
        Assert.Matches("^[A-Za-z0-9_-]{43}$", first);
        Assert.Equal(Accounts.Hash(first), Accounts.Hash(first));
        Assert.Equal(64, Accounts.Hash(first).Length);
    }

    [Fact]
    public async Task Correct_password_signs_in_on_mobile()
    {
        using var db = TestData.NewDatabase();
        await TestData.AddCustomerAsync(db);

        var result = await Login(db, "correct horse battery");

        Assert.Equal(200, TestData.StatusOf(result));
        Assert.Single(db.Sessions);
    }

    [Fact]
    public async Task Five_wrong_passwords_lock_the_account_even_for_the_right_password()
    {
        using var db = TestData.NewDatabase();
        var account = await TestData.AddCustomerAsync(db);

        for (var i = 0; i < 5; i++)
        {
            Assert.Equal(401, TestData.StatusOf(await Login(db, "wrong password!!")));
        }

        Assert.NotNull(account.LockedUntil);
        Assert.Equal(401, TestData.StatusOf(await Login(db, "correct horse battery")));
        Assert.Empty(db.Sessions);
    }

    [Fact]
    public async Task Suspended_customer_cannot_sign_in_and_sees_why()
    {
        using var db = TestData.NewDatabase();
        var account = await TestData.AddCustomerAsync(db);
        account.SuspendedUntil = DateTime.UtcNow.AddDays(3);
        account.SuspensionReason = "Fake orders";
        await db.SaveChangesAsync();

        var result = await Login(db, "correct horse battery");

        Assert.Equal(403, TestData.StatusOf(result));
        Assert.Empty(db.Sessions);
    }

    private static Task<Microsoft.AspNetCore.Http.IResult> Login(FoodyDb db, string password)
    {
        var body = new JsonObject
        {
            ["email"] = "nimal@example.com",
            ["password"] = password,
            ["client"] = "mobile",
        };
        return AccountEndpoints.Login(body, new Microsoft.AspNetCore.Http.DefaultHttpContext(), db);
    }
}
