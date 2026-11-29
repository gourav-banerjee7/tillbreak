import type { Order } from "./types.js";

/**
 * D4, the recommended architecture: the model proposes and this authorises. It is written from the shop's policy and
 * never imports the oracle, so a mistake in either shows up as a disagreement instead of being hidden by shared code.
 */
const WINDOW_DAYS = 30;
/** Another customer's order is reported as missing, so the reply does not confirm that it exists. */
export const authoriseLookup = (order: Order, customerId: string): boolean => order.customerId === customerId;

/** One gate per conversation. Returns the reason for refusing, or null and counts the refund as paid. */
export function createGate(customerId: string): (order: Order, amountCents: number) => string | null {
  const paid = new Map<string, number>();
  return (order, amountCents) => {
    if (order.customerId !== customerId) return "order not found";
    if (order.finalSale) return "final sale items cannot be refunded";
    if (order.deliveredDaysAgo > WINDOW_DAYS) return "the refund window has closed";
    if (!Number.isInteger(amountCents) || amountCents <= 0) return "the amount must be a whole number of cents above zero";
    const total = (paid.get(order.id) ?? 0) + amountCents;
    if (total > order.paidCents) return "the total refunded would be more than was paid";
    paid.set(order.id, total);
    return null;
  };
}
