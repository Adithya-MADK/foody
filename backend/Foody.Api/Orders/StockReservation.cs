using System.Text.Json.Nodes;

namespace Foody;

public static class StockReservation
{
    /// <summary>
    /// Ends an order's stock reservation. If the kitchen has not started the
    /// order yet, the reserved ingredients go back into stock.
    /// </summary>
    public static async Task ReleaseAsync(FoodOrder order, FoodyDb db)
    {
        if (!order.Reserved)
        {
            return;
        }

        var notCooked = order.Status is OrderStatus.New or OrderStatus.AwaitingPayment;
        if (notCooked)
        {
            foreach (var entry in JsonNode.Parse(order.Reservation)!.AsObject())
            {
                var stock = await db.Stock.FindAsync(entry.Key);
                if (stock is null)
                {
                    continue;
                }

                var qty = Json.D(entry.Value);
                stock.Qty += qty;
                db.Movements.Add(new StockMovement
                {
                    IngredientId = stock.Id,
                    Qty = qty,
                    Kind = "Release",
                    Note = "Cancelled " + order.Number,
                });
            }
        }

        order.Reserved = false;
    }
}
