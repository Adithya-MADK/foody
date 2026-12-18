using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Testcontainers.PostgreSql;
using Xunit;

namespace Foody.Tests.Integration;

[CollectionDefinition(Name)]
public sealed class IntegrationCollection : ICollectionFixture<FoodyApp>
{
    public const string Name = "Integration";
}

/// <summary>
/// The real API running in memory against a throwaway PostgreSQL container with
/// the real migrations applied. The container is created for this test run and
/// deleted afterwards; no other database can be reached.
/// </summary>
public sealed class FoodyApp : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string RemoteIpHeader = "X-Test-Remote-Ip";
    private static int lastIp;

    private readonly PostgreSqlContainer postgres = new PostgreSqlBuilder("postgres:17-alpine")
        .WithDatabase("foody_integration_tests")
        .Build();

    public TestMailbox Mailbox { get; } = new();
    public ConcurrencyGate Gate { get; } = new();

    async Task IAsyncLifetime.InitializeAsync()
    {
        await postgres.StartAsync();
        _ = Server; // starts the app, which runs the migrations

        using var scope = Services.CreateScope();
        var used = scope.ServiceProvider.GetRequiredService<FoodyDb>().Database.GetConnectionString();
        if (used != postgres.GetConnectionString())
        {
            throw new InvalidOperationException("Integration tests must only use their own container database.");
        }
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        await base.DisposeAsync();
        Mailbox.Dispose();
        await postgres.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // These settings take priority over environment variables on the machine.
        builder.UseEnvironment("Development");
        builder.UseSetting("ConnectionStrings:Postgres", postgres.GetConnectionString());
        builder.UseSetting("Public:Url", "https://localhost");
        builder.UseSetting("Owner:Email", "first-owner@example.com");
        builder.UseSetting("Owner:InitialPassword", "only-used-in-tests");
        builder.UseSetting("Smtp:Host", "127.0.0.1");
        builder.UseSetting("Smtp:Port", Mailbox.Port.ToString());
        builder.UseSetting("Smtp:UseTls", "false");
        builder.UseSetting("Smtp:From", "foody@example.com");
        builder.UseSetting("Smtp:Username", "");
        builder.UseSetting("PayHere:Enabled", "false");

        builder.ConfigureTestServices(services =>
        {
            // Second safeguard: replace the database registration itself, before
            // the app's startup migrations run.
            services.RemoveAll<DbContextOptions<FoodyDb>>();
            services.RemoveAll<IDbContextOptionsConfiguration<FoodyDb>>();
            services.AddDbContext<FoodyDb>(o => o.UseNpgsql(postgres.GetConnectionString()).AddInterceptors(Gate));

            // The once-a-minute cleanup job would change data in the middle of a test.
            services.Remove(services.Single(s => s.ServiceType == typeof(IHostedService) && s.ImplementationType == typeof(PaymentExpiry)));
            services.AddSingleton<IStartupFilter, RemoteIpFilter>();
        });
    }

    /// <summary>Runs code with a fresh database context.</summary>
    public async Task<T> DbAsync<T>(Func<FoodyDb, Task<T>> work)
    {
        using var scope = Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<FoodyDb>());
    }

    public Task DbAsync(Func<FoodyDb, Task> work) => DbAsync(async db =>
    {
        await work(db);
        return true;
    });

    /// <summary>Empties every table, so each test starts from the same state.</summary>
    public async Task ResetAsync()
    {
        Gate.Reset();
        Mailbox.Clear();
        await DbAsync(async db =>
        {
            var tables = string.Join(", ", db.Model.GetEntityTypes().Select(t => $"\"{t.GetTableName()}\""));
#pragma warning disable EF1002 // table names come from the model, not from input
            await db.Database.ExecuteSqlRawAsync($"TRUNCATE {tables}");
#pragma warning restore EF1002
        });
    }

    /// <summary>
    /// An HTTP client with its own IP address, so rate limits used up by one
    /// test do not affect another. Cookies are handled by the tests themselves.
    /// </summary>
    public HttpClient NewClient(string? ip = null)
    {
        var client = CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            HandleCookies = false,
            AllowAutoRedirect = false,
        });
        client.DefaultRequestHeaders.Add(RemoteIpHeader, ip ?? NewIp());
        return client;
    }

    public static string NewIp()
    {
        var n = Interlocked.Increment(ref lastIp);
        return $"10.1.{n / 250}.{(n % 250) + 1}";
    }

    /// <summary>The in-memory server has no network connection, so tests supply the caller's address.</summary>
    private sealed class RemoteIpFilter : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use((ctx, following) =>
            {
                ctx.Connection.RemoteIpAddress = IPAddress.Parse(ctx.Request.Headers[RemoteIpHeader].ToString());
                return following(ctx);
            });
            next(app);
        };
    }
}

/// <summary>
/// Base class: every test starts with an open kitchen, one owner and no customers.
/// Needs Docker. Skip with: dotnet test --filter "Category!=Integration"
/// </summary>
[Collection(IntegrationCollection.Name)]
[Trait("Category", "Integration")]
public abstract class IntegrationTest(FoodyApp app) : IAsyncLifetime
{
    protected const string Password = "correct horse battery";
    protected const string OwnerEmail = "owner@example.com";

    protected FoodyApp App => app;

    public virtual async Task InitializeAsync()
    {
        await app.ResetAsync();
        await app.DbAsync(async db =>
        {
            await TestData.SeedKitchenAsync(db);
            var owner = await TestData.AddCustomerAsync(db, OwnerEmail, Password);
            owner.Role = Roles.Owner;
            await db.SaveChangesAsync();
        });
    }

    public Task DisposeAsync() => Task.CompletedTask;

    // ---- Accounts ----

    protected Task<CustomerAccount> AddCustomerAsync(string email = "nimal@example.com") =>
        app.DbAsync(db => TestData.AddCustomerAsync(db, email, Password));

    protected static Task<HttpResponseMessage> LoginAsync(HttpClient client, string email, string password = Password, string kind = "mobile") =>
        client.PostAsJsonAsync("/api/auth/login", new { email, password, client = kind });

    /// <summary>A mobile client signed in through the real login endpoint.</summary>
    protected async Task<HttpClient> SignInAsync(string email)
    {
        var client = app.NewClient();
        var body = await ReadAsync(await LoginAsync(client, email));
        client.DefaultRequestHeaders.Authorization = new("Bearer", (string)body["accessToken"]!);
        return client;
    }

    protected Task<HttpClient> SignInOwnerAsync() => SignInAsync(OwnerEmail);

    protected async Task<(HttpClient Client, CustomerAccount Account)> NewCustomerAsync(string email = "nimal@example.com")
    {
        var account = await AddCustomerAsync(email);
        return (await SignInAsync(email), account);
    }

    // ---- Orders and stock ----

    protected static Task<HttpResponseMessage> OrderAsync(HttpClient client, OrderInput? order = null) =>
        client.PostAsJsonAsync("/api/orders", order ?? TestData.TakeawayBurger());

    protected async Task<Guid> PlaceOrderAsync(HttpClient client, OrderInput? order = null) =>
        (Guid)(await ReadAsync(await OrderAsync(client, order)))["id"]!;

    protected Task SetStockAsync(string id, decimal qty) =>
        app.DbAsync(db => db.Stock.Where(s => s.Id == id).ExecuteUpdateAsync(s => s.SetProperty(i => i.Qty, qty)));

    protected Task<decimal> StockOfAsync(string id) =>
        app.DbAsync(db => db.Stock.Where(s => s.Id == id).Select(s => s.Qty).SingleAsync());

    protected Task<int> OrderCountAsync() => app.DbAsync(db => db.Orders.CountAsync());

    protected static Task<HttpResponseMessage> SetStatusAsync(HttpClient owner, Guid order, string status) =>
        owner.PostAsJsonAsync($"/api/admin/orders/{order}/status", new { status });

    protected static Task<HttpResponseMessage> MarkPaidAsync(HttpClient owner, Guid order) =>
        owner.PostAsJsonAsync($"/api/admin/orders/{order}/paid", new { });

    // ---- Responses ----

    /// <summary>Checks the status code and returns the JSON body.</summary>
    protected static async Task<JsonObject> ReadAsync(HttpResponseMessage response, HttpStatusCode expected = HttpStatusCode.OK)
    {
        var text = await response.Content.ReadAsStringAsync();
        Assert.True(expected == response.StatusCode, $"Expected {(int)expected} but got {(int)response.StatusCode}: {text}");
        return JsonNode.Parse(text)!.AsObject();
    }

    /// <summary>Checks the status code and returns the error message shown to the user.</summary>
    protected static async Task<string> ErrorAsync(HttpResponseMessage response, HttpStatusCode expected) =>
        (string)(await ReadAsync(response, expected))["error"]!;
}
