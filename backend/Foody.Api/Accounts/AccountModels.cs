namespace Foody;

public static class Roles
{
    public const string Customer = "Customer";
    public const string Owner = "Owner";
}

public sealed class CustomerAccount
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Email { get; set; } = "";
    public string Name { get; set; } = "";
    public string Phone { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string Role { get; set; } = Roles.Customer;
    public bool Verified { get; set; }
    public bool Deleted { get; set; }

    // Brute-force protection
    public int FailedLogins { get; set; }
    public DateTime? LockedUntil { get; set; }

    // Moderation by the restaurant owner
    public DateTime? SuspendedUntil { get; set; }
    public string SuspensionReason { get; set; } = "";
    public bool Banned { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string Favorites { get; set; } = "[]";

    public bool IsSuspended => SuspendedUntil is not null && SuspendedUntil > DateTime.UtcNow;
}

public sealed class AccountSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AccountId { get; set; }
    public string TokenHash { get; set; } = "";
    public string Csrf { get; set; } = "";
    public DateTime ExpiresAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>A one-time email link: verify email or reset password.</summary>
public sealed class AccountAction
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AccountId { get; set; }
    public string TokenHash { get; set; } = "";
    public string Kind { get; set; } = "";
    public DateTime ExpiresAt { get; set; }
    public DateTime? UsedAt { get; set; }
}

public sealed class SavedAddress
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AccountId { get; set; }
    public string Label { get; set; } = "";
    public string Address { get; set; } = "";
    public double Latitude { get; set; }
    public double Longitude { get; set; }
}

public sealed class SecurityAudit
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? AccountId { get; set; }
    public string Kind { get; set; } = "";
    public string Reference { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
