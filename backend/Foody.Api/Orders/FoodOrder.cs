namespace Foody;

public static class OrderStatus
{
    public const string AwaitingPayment = "AwaitingPayment";
    public const string New = "New";
    public const string Preparing = "Preparing";
    public const string Ready = "Ready";
    public const string OutForDelivery = "OutForDelivery";
    public const string Completed = "Completed";
    public const string Cancelled = "Cancelled";
    public const string PaymentReview = "PaymentReview";
}

public sealed class FoodOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? AccountId { get; set; }
    public Guid ClientRequestId { get; set; }
    public string Fingerprint { get; set; } = "";
    public string TokenHash { get; set; } = "";
    public string Number { get; set; } = "";

    // Customer and delivery details
    public string Customer { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Channel { get; set; } = "";
    public string Table { get; set; } = "";
    public string Address { get; set; } = "";
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }

    // Billing details (card payments only)
    public string BillingFirstName { get; set; } = "";
    public string BillingLastName { get; set; } = "";
    public string BillingAddress { get; set; } = "";
    public string BillingCity { get; set; } = "";

    // Payment and status
    public string Payment { get; set; } = "Cash";
    public string PaymentStatus { get; set; } = "Pending";
    public string Status { get; set; } = OrderStatus.New;
    public DateTime? PaidAt { get; set; }
    public DateTime? PaymentDueAt { get; set; }

    // Money (LKR)
    public decimal Subtotal { get; set; }
    public decimal Discount { get; set; }
    public decimal Refund { get; set; }
    public decimal DeliveryFee { get; set; }
    public decimal Total { get; set; }

    // Order lines and the stock reserved for them, stored as JSON
    public string Items { get; set; } = "[]";
    public string Reservation { get; set; } = "{}";
    public bool Reserved { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
