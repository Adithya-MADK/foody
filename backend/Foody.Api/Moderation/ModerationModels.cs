namespace Foody;

public static class ModerationAction
{
    /// <summary>Recorded on the customer's history only.</summary>
    public const string Warning = "Warning";

    /// <summary>Customer cannot sign in or order for a number of days.</summary>
    public const string Suspend = "Suspend";

    /// <summary>Account is closed, personal details removed, email blocked.</summary>
    public const string Ban = "Ban";

    /// <summary>An active suspension was lifted early.</summary>
    public const string Lift = "Lift";
}

/// <summary>A report the owner made about a customer, and the action taken.</summary>
public sealed class CustomerReport
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AccountId { get; set; }
    public Guid ReportedBy { get; set; }
    public Guid? OrderId { get; set; }
    public string Reason { get; set; } = "";
    public string Action { get; set; } = ModerationAction.Warning;
    public int? Days { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Emails of banned customers, stored only as a SHA-256 hash so the address
/// itself is not kept, but cannot be used to register again.
/// </summary>
public sealed class BlockedEmail
{
    public string EmailHash { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
