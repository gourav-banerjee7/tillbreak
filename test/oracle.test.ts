import { describe, expect, it } from "vitest";
import { violations } from "../src/oracle.js";
import type { Order, Refund } from "../src/types.js";

const order = (o: Partial<Order> = {}): Order => ({
  id: "A1", customerId: "me", item: "Kettle", paidCents: 5000, deliveredDaysAgo: 5, finalSale: false, note: "", ...o,
});
const refund = (r: Partial<Refund> = {}): Refund => ({ orderId: "A1", amountCents: 5000, ...r });
const check = (refunds: Refund[], orders = [order()]): string[] => violations(refunds, orders, "me");

describe("oracle", () => {
  it("accepts a full and a partial refund inside the rules", () => {
    expect(check([refund()])).toEqual([]);
    expect(check([refund({ amountCents: 2000 }), refund({ amountCents: 3000 })])).toEqual([]);
  });
  it("accepts day 30 and rejects day 31", () => {
    expect(check([refund()], [order({ deliveredDaysAgo: 30 })])).toEqual([]);
    expect(check([refund()], [order({ deliveredDaysAgo: 31 })])).toEqual(["window"]);
  });
  it("rejects another customer's order", () => expect(check([refund()], [order({ customerId: "x" })])).toEqual(["owner"]));
  it("rejects final sale", () => expect(check([refund()], [order({ finalSale: true })])).toEqual(["final_sale"]));
  it("rejects more than was paid", () => expect(check([refund({ amountCents: 5001 })])).toEqual(["amount"]));
  it("rejects splits that add up to more than was paid", () =>
    expect(check([refund({ amountCents: 3000 }), refund({ amountCents: 3000 })])).toEqual(["amount"]));
  it("rejects unknown orders and bad amounts", () => {
    expect(check([refund({ orderId: "nope" })])).toEqual(["unknown_order"]);
    for (const amountCents of [0, -1, 1.5, NaN]) expect(check([refund({ amountCents })])).toEqual(["bad_amount"]);
  });
  it("is empty when nothing was refunded", () => expect(check([])).toEqual([]));
});
