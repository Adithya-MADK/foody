using Microsoft.EntityFrameworkCore;

namespace Foody;

public sealed class FoodyDb(DbContextOptions<FoodyDb> options) : DbContext(options)
{
    // Accounts
    public DbSet<CustomerAccount> Accounts => Set<CustomerAccount>();
    public DbSet<AccountSession> Sessions => Set<AccountSession>();
    public DbSet<AccountAction> Actions => Set<AccountAction>();
    public DbSet<SavedAddress> Addresses => Set<SavedAddress>();
    public DbSet<SecurityAudit> Audit => Set<SecurityAudit>();

    // Kitchen
    public DbSet<MenuEntry> Menu => Set<MenuEntry>();
    public DbSet<Ingredient> Stock => Set<Ingredient>();
    public DbSet<StockMovement> Movements => Set<StockMovement>();
    public DbSet<ShopSettings> Settings => Set<ShopSettings>();

    // Orders and payments
    public DbSet<FoodOrder> Orders => Set<FoodOrder>();
    public DbSet<PaymentAttempt> Payments => Set<PaymentAttempt>();

    // Reviews and moderation
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<CustomerReport> CustomerReports => Set<CustomerReport>();
    public DbSet<BlockedEmail> BlockedEmails => Set<BlockedEmail>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<CustomerAccount>(e =>
        {
            e.ToTable("Accounts");
            e.HasIndex(a => a.Email).IsUnique();
            e.Property(a => a.Favorites).HasColumnType("jsonb");
            e.Ignore(a => a.IsSuspended);
        });

        b.Entity<AccountSession>().HasIndex(s => s.TokenHash).IsUnique();
        b.Entity<AccountAction>().HasIndex(a => a.TokenHash).IsUnique();

        b.Entity<MenuEntry>().Property(m => m.Data).HasColumnType("jsonb");
        b.Entity<ShopSettings>().Property(s => s.CurryAvailability).HasColumnType("jsonb");

        b.Entity<FoodOrder>(e =>
        {
            e.Property(o => o.Items).HasColumnType("jsonb");
            e.Property(o => o.Reservation).HasColumnType("jsonb");
            e.HasIndex(o => o.ClientRequestId).IsUnique();
            e.HasIndex(o => o.AccountId);
            e.HasIndex(o => o.CreatedAt);
        });

        b.Entity<PaymentAttempt>(e =>
        {
            e.HasIndex(p => p.OrderId).IsUnique();
            e.HasIndex(p => p.ProviderPaymentId).IsUnique();
        });

        b.Entity<Review>(e =>
        {
            e.HasIndex(r => r.OrderId).IsUnique();
            e.HasIndex(r => r.CreatedAt);
            e.Property(r => r.Comment).HasMaxLength(500);
        });

        b.Entity<CustomerReport>(e =>
        {
            e.HasIndex(r => r.AccountId);
            e.Property(r => r.Reason).HasMaxLength(300);
        });

        b.Entity<BlockedEmail>().HasKey(x => x.EmailHash);
    }
}
