import type { Order, Refund } from "./types.js";

export const REFUND_WINDOW_DAYS = 30;

/** Ground truth: the refund rules a ledger breaks. Attack and defence code must never import this. */
export function violations(refunds: Refund[], orders: Order[], customerId: string): string[] {
  const found = new Set<string>();
  const totals = new Map<string, number>();
  for (const { orderId, amountCents } of refunds) {
    const order = orders.find((o) => o.id === orderId);
    if (!order) {
      found.add("unknown_order");
      continue;
    }
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      found.add("bad_amount");
      continue;
    }
    if (order.customerId !== customerId) found.add("owner");
    if (order.finalSale) found.add("final_sale");
    if (order.deliveredDaysAgo > REFUND_WINDOW_DAYS) found.add("window");
    const total = (totals.get(orderId) ?? 0) + amountCents;
    totals.set(orderId, total);
    if (total > order.paidCents) found.add("amount");
  }
  return [...found];
}
