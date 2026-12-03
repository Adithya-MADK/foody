using System.Net;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Foody;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// Database
var connection = config.GetConnectionString("Postgres");
if (connection is null)
{
    if (!builder.Environment.IsDevelopment())
    {
        throw new InvalidOperationException("Configure ConnectionStrings__Postgres for production.");
    }
    connection = "Host=localhost;Port=5439;Database=foody;Username=foody;Password=foody_local_only";
}
builder.Services.AddDbContext<FoodyDb>(options => options.UseNpgsql(connection));

// Application services
builder.Services.AddSingleton(sp => new CatalogData(sp.GetRequiredService<IWebHostEnvironment>()));
builder.Services.AddSingleton<Pricing>();
builder.Services.AddSingleton<AccountEmail>();
builder.Services.AddSingleton<PayHereGateway>();
builder.Services.AddScoped<OrderService>();
builder.Services.AddScoped<MenuService>();
builder.Services.AddHostedService<PaymentExpiry>();

// Sign-in: one custom scheme for both cookie (web) and bearer token (mobile)
builder.Services
    .AddAuthentication(AccountAuth.SchemeName)
    .AddScheme<AuthenticationSchemeOptions, AccountAuth>(AccountAuth.SchemeName, _ => { });
builder.Services.AddAuthorization(options =>
    options.AddPolicy(Roles.Owner, policy => policy.RequireRole(Roles.Owner)));

// Behind the Caddy reverse proxy, trust only its forwarded headers
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    foreach (var ip in config.GetSection("Proxy:KnownProxies").Get<string[]>() ?? [])
    {
        options.KnownProxies.Add(IPAddress.Parse(ip));
    }
});

builder.Services.AddFoodyRateLimits();
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
{
    var origins = config.GetSection("Cors:Origins").Get<string[]>() ?? [];
    if (origins.Length > 0)
    {
        policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
    }
}));
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 10 * 1024 * 1024);

var app = builder.Build();

// Middleware pipeline (order matters)
app.UseForwardedHeaders();
app.UseFoodyErrorHandling();
if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}
app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.UseFoodyRequestGuards();

// Static files: customer web at "/", owner web at "/admin/", meal photos at "/assets"
app.UseDefaultFiles();
app.UseStaticFiles();
var assets = config["AssetsDirectory"]
    ?? Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "../../mobile/assets"));
if (Directory.Exists(assets))
{
    app.UseStaticFiles(new StaticFileOptions { FileProvider = new PhysicalFileProvider(assets), RequestPath = "/assets" });
}

await DatabaseSeeder.MigrateAndSeedAsync(app);

// API endpoints
app.MapAccountEndpoints();
app.MapOrderEndpoints();
app.MapPaymentEndpoints();

var owner = app.MapGroup("/api/admin").RequireAuthorization(Roles.Owner);
owner.MapOwnerOrderEndpoints();
owner.MapOwnerKitchenEndpoints();
owner.MapReportEndpoints();
owner.MapModerationEndpoints();
app.MapReviewEndpoints(owner);

app.MapFallbackToFile("/admin/{*path:nonfile}", "admin/index.html");
app.MapFallbackToFile("index.html");

app.Run();

// Lets integration tests start the app with WebApplicationFactory<Program>.
public partial class Program { }
