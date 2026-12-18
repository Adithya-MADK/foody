using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Foody.Tests.Integration;

/// <summary>
/// Holds new orders just before they are saved until the expected number have
/// arrived. Every order has then already read the same stock, so a race happens
/// on every run instead of only when the timing is lucky.
/// </summary>
public sealed class ConcurrencyGate : SaveChangesInterceptor
{
    private readonly object sync = new();
    private int waitingFor;
    private TaskCompletionSource opened = new();

    /// <summary>Makes the next <paramref name="orders"/> order saves wait for each other.</summary>
    public void HoldUntil(int orders)
    {
        lock (sync)
        {
            waitingFor = orders;
            opened = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        }
    }

    /// <summary>Lets every order through again.</summary>
    public void Reset()
    {
        lock (sync)
        {
            waitingFor = 0;
            opened.TrySetResult();
        }
    }

    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        Task? wait = null;
        if (eventData.Context!.ChangeTracker.Entries<FoodOrder>().Any(e => e.State == EntityState.Added))
        {
            lock (sync)
            {
                if (waitingFor > 0)
                {
                    wait = opened.Task;
                    if (--waitingFor == 0)
                    {
                        opened.SetResult();
                    }
                }
            }
        }

        if (wait is not null)
        {
            // Fails loudly if the orders never overlapped, rather than passing without a race.
            await wait.WaitAsync(TimeSpan.FromSeconds(15), cancellationToken);
        }
        return result;
    }
}
