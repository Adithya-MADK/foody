using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Foody.Tests.Integration;

public class LoginSecurityIntegrationTests(FoodyApp app) : IntegrationTest(app)
{
    private const string Email = "nimal@example.com";
    private const string OldName = "Nimal Perera";
    private const string NewName = "Changed";
    private const int LoginsPerMinute = 20;
    private const int OrdersPerMinute = 30;

    // ---- Rate limits ----

    [Fact]
    public async Task Sign_in_attempts_are_limited_per_ip_address()
    {
        var attacker = App.NewClient();
        Assert.All(await GuessPasswordsAsync(attacker, LoginsPerMinute), s => Assert.Equal(HttpStatusCode.Unauthorized, s));

        // Even the right password is now refused from this address...
        Assert.Equal(HttpStatusCode.TooManyRequests, (await LoginAsync(attacker, OwnerEmail)).StatusCode);
        // ...but everyone else can still sign in.
        Assert.Equal(HttpStatusCode.OK, (await LoginAsync(App.NewClient(), OwnerEmail)).StatusCode);
    }

    [Fact]
    public async Task Forged_forwarding_header_does_not_avoid_the_sign_in_limit()
    {
        var attacker = App.NewClient();
        var last = HttpStatusCode.OK;
        for (var i = 0; i <= LoginsPerMinute; i++)
        {
            attacker.DefaultRequestHeaders.Remove("X-Forwarded-For");
            attacker.DefaultRequestHeaders.Add("X-Forwarded-For", $"203.0.113.{i + 1}");
            last = (await GuessPasswordsAsync(attacker, 1)).Single();
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, last);
    }

    [Fact]
    public async Task Writing_the_url_differently_does_not_avoid_the_sign_in_limit()
    {
        var attacker = App.NewClient();
        await GuessPasswordsAsync(attacker, LoginsPerMinute);

        foreach (var sameEndpoint in new[] { "/api/auth/LOGIN", "/API/auth/login", "/api/auth/login/" })
        {
            var response = await attacker.PostAsJsonAsync(sameEndpoint, new { email = OwnerEmail, password = Password });
            Assert.True(response.StatusCode == HttpStatusCode.TooManyRequests, $"{sameEndpoint} answered {(int)response.StatusCode}");
        }
    }

    [Fact]
    public async Task Order_requests_are_limited_per_ip_address()
    {
        var (customer, _) = await NewCustomerAsync();
        var order = TestData.TakeawayBurger();
        for (var i = 0; i < OrdersPerMinute; i++)
        {
            Assert.Equal(HttpStatusCode.OK, (await OrderAsync(customer, order)).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await OrderAsync(customer, order)).StatusCode);
    }

    // ---- Web session cookie and CSRF ----

    [Fact]
    public async Task Web_session_token_is_only_in_a_protected_cookie()
    {
        await AddCustomerAsync();

        var response = await LoginAsync(App.NewClient(), Email, kind: "web");

        var body = await ReadAsync(response);
        var cookie = Assert.Single(response.Headers.GetValues("Set-Cookie"));
        var attributes = cookie.ToLowerInvariant().Split("; ");
        Assert.Contains("httponly", attributes);
        Assert.Contains("secure", attributes);
        Assert.Contains("samesite=lax", attributes);
        var token = cookie.Split(';')[0].Split('=', 2)[1];
        Assert.Null(body["accessToken"]);
        Assert.DoesNotContain(token, body.ToJsonString());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("not-the-right-token")]
    public async Task Web_request_without_the_right_csrf_token_changes_nothing(string? csrf)
    {
        await AddCustomerAsync();
        var (browser, _) = await SignInOnWebAsync();

        var response = await RenameAsync(browser, csrf);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(OldName, await NameAsync());
    }

    [Fact]
    public async Task Csrf_token_works_only_for_its_own_session()
    {
        await AddCustomerAsync();
        var (browser, csrf) = await SignInOnWebAsync();
        var (_, otherCsrf) = await SignInOnWebAsync();

        Assert.Equal(HttpStatusCode.Forbidden, (await RenameAsync(browser, otherCsrf)).StatusCode);
        Assert.Equal(OldName, await NameAsync());

        Assert.Equal(HttpStatusCode.OK, (await RenameAsync(browser, csrf)).StatusCode);
        Assert.Equal(NewName, await NameAsync());
    }

    [Fact]
    public async Task Requests_from_another_website_are_refused()
    {
        await AddCustomerAsync();
        var (browser, csrf) = await SignInOnWebAsync();

        browser.DefaultRequestHeaders.Add("Origin", "https://evil.example");
        Assert.Equal(HttpStatusCode.Forbidden, (await RenameAsync(browser, csrf)).StatusCode);
        Assert.Equal(OldName, await NameAsync());

        browser.DefaultRequestHeaders.Remove("Origin");
        browser.DefaultRequestHeaders.Add("Origin", "https://localhost"); // FOODY's own address
        Assert.Equal(HttpStatusCode.OK, (await RenameAsync(browser, csrf)).StatusCode);
    }

    // ---- Ending sessions ----

    [Fact]
    public async Task Old_cookie_stops_working_after_signing_out()
    {
        await AddCustomerAsync();
        var (browser, csrf) = await SignInOnWebAsync();
        Assert.Equal(HttpStatusCode.OK, (await browser.GetAsync("/api/account/me")).StatusCode);

        var logout = new HttpRequestMessage(HttpMethod.Post, "/api/account/logout");
        logout.Headers.Add("X-CSRF-Token", csrf);
        Assert.Equal(HttpStatusCode.OK, (await browser.SendAsync(logout)).StatusCode);

        // The client still sends the same cookie, as a thief with a copy would.
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/account/me")).StatusCode);
    }

    [Fact]
    public async Task Password_reset_signs_out_every_device_and_its_link_works_once()
    {
        const string newPassword = "a brand new password";
        var (phone, _) = await NewCustomerAsync(Email);
        var (browser, _) = await SignInOnWebAsync();
        var visitor = App.NewClient();

        await ReadAsync(await visitor.PostAsJsonAsync("/api/auth/forgot-password", new { email = Email }));
        var token = Assert.Single(App.Mailbox.To(Email)).Token("reset");
        await ReadAsync(await visitor.PostAsJsonAsync("/api/auth/reset-password", new { token, password = newPassword }));

        Assert.Equal(HttpStatusCode.Unauthorized, (await phone.GetAsync("/api/account/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.GetAsync("/api/account/me")).StatusCode);

        var reused = await visitor.PostAsJsonAsync("/api/auth/reset-password", new { token, password = "attacker password" });
        Assert.Equal(HttpStatusCode.BadRequest, reused.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await LoginAsync(visitor, Email, Password)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await LoginAsync(visitor, Email, newPassword)).StatusCode);
    }

    /// <summary>Tries a different account each time, so the per-account lockout is not what stops it.</summary>
    private static async Task<List<HttpStatusCode>> GuessPasswordsAsync(HttpClient client, int times)
    {
        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < times; i++)
        {
            statuses.Add((await LoginAsync(client, $"guess{i}@example.com", "a guessed password")).StatusCode);
        }
        return statuses;
    }

    /// <summary>A browser signed in with the session cookie, and its CSRF token.</summary>
    private async Task<(HttpClient Browser, string Csrf)> SignInOnWebAsync()
    {
        var browser = App.NewClient();
        var response = await LoginAsync(browser, Email, kind: "web");
        var csrf = (string)(await ReadAsync(response))["csrf"]!;
        browser.DefaultRequestHeaders.Add("Cookie", response.Headers.GetValues("Set-Cookie").Single().Split(';')[0]);
        return (browser, csrf);
    }

    private static Task<HttpResponseMessage> RenameAsync(HttpClient browser, string? csrf)
    {
        var request = new HttpRequestMessage(HttpMethod.Put, "/api/account/me") { Content = JsonContent.Create(new { name = NewName }) };
        if (csrf is not null)
        {
            request.Headers.Add("X-CSRF-Token", csrf);
        }
        return browser.SendAsync(request);
    }

    private Task<string> NameAsync() =>
        App.DbAsync(db => db.Accounts.Where(a => a.Email == Email).Select(a => a.Name).SingleAsync());
}
