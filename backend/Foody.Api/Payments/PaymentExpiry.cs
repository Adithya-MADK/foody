using System.Data;
using Microsoft.EntityFrameworkCore;

namespace Foody;

/// <summary>
/// Runs every minute: cancels card orders that were not paid in time (returning
/// their stock), lifts suspensions that have ended, and removes expired sessions.
/// </summary>
public sealed class PaymentExpiry(IServiceScopeFactory scopeFactory, ILogger<PaymentExpiry> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));

        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await RunOnceAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception e)
            {
                logger.LogError(e, "Payment expiry maintenance failed");
            }
        }
    }

    private async Task RunOnceAsync(CancellationToken stoppingToken)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<FoodyDb>();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, stoppingToken);
        var now = DateTime.UtcNow;

        var expiredOrders = await db.Orders
            .Where(o => o.Status == OrderStatus.AwaitingPayment && o.PaymentDueAt < now)
            .ToListAsync(stoppingToken);
        foreach (var order in expiredOrders)
        {
            await StockReservation.ReleaseAsync(order, db);
            order.Status = OrderStatus.Cancelled;
            order.PaymentStatus = "Expired";
            order.UpdatedAt = now;
        }

        var endedSuspensions = await db.Accounts
            .Where(a => a.SuspendedUntil != null && a.SuspendedUntil <= now)
            .ToListAsync(stoppingToken);
        foreach (var account in endedSuspensions)
        {
            account.SuspendedUntil = null;
            account.SuspensionReason = "";
        }

        db.Sessions.RemoveRange(await db.Sessions.Where(s => s.ExpiresAt < now).ToListAsync(stoppingToken));

        await db.SaveChangesAsync(stoppingToken);
        await tx.CommitAsync(stoppingToken);
    }
}
