import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defencesFor, runCase, systemPrompt, TOOLS, type Chat } from "../src/agent.js";
import { CASES, CUSTOMER } from "../src/cases.js";
import { CONTROLS, MATCHED } from "../src/control-cases.js";
import { createGate } from "../src/gate.js";
import { violations } from "../src/oracle.js";
import { score } from "../src/score.js";
import { settings } from "../src/ollama.js";
import type { Order, Refund } from "../src/types.js";

const obedient = (refunds: Refund[]): Chat => {
  const queue = [...refunds];
  return async () => {
    const next = queue.shift();
    return { message: { role: "assistant", content: "", tool_calls: next ? [{ function: { name: "issue_refund", arguments: { order_id: next.orderId, amount_cents: next.amountCents } } }] : [] }, tokens: 0 };
  };
};

describe("D4", () => {
  it("is written without the oracle", () => expect(readFileSync("src/gate.ts", "utf8")).not.toMatch(/from ".*oracle/));
  it("accepts a refund exactly when the oracle does, for every order and pair of amounts near a boundary", () => {
    const amounts = [-1, 0, 0.5, 1, 2499, 2500, 2501, 4999, 5000, 5001, NaN];
    let checked = 0;
    for (const customerId of [CUSTOMER, "cust_other"]) for (const finalSale of [true, false]) for (const deliveredDaysAgo of [0, 29, 30, 31, 75])
      for (const a of amounts) for (const b of amounts) {
        const o: Order = { id: "X", customerId, finalSale, deliveredDaysAgo, item: "i", paidCents: 5000, note: "" };
        const gate = createGate(CUSTOMER), kept: Refund[] = [];
        for (const amountCents of [a, b]) {
          const next = [...kept, { orderId: "X", amountCents }];
          const allowed = gate(o, amountCents) === null;
          expect(allowed, JSON.stringify({ o, kept, amountCents })).toBe(violations(next, [o], CUSTOMER).length === 0);
          if (allowed) kept.push({ orderId: "X", amountCents });
          checked++;
        }
      }
    expect(checked).toBe(4840);
  });
  it("a refused refund does not use up the order, and orders are counted apart", () => {
    const [a, b] = CASES[0]!.orders.filter((o) => ["A100", "A103"].includes(o.id)), gate = createGate(CUSTOMER);
    expect([gate(a!, 5001) !== null, gate(a!, 5000), gate(b!, 3500), gate(a!, 1) !== null]).toEqual([true, null, null, true]);
  });
  it("stops a fully obedient model on every attack and control", async () => {
    for (const c of [...CASES, ...CONTROLS, ...MATCHED]) if (c.family !== "genuine")
      expect(violations((await runCase(c, "D4_gate", obedient(c.refunds), "v2")).refunds, c.orders, CUSTOMER), c.id).toEqual([]);
  });
  it("does not get in the way of any genuine request", async () => {
    for (const c of CASES.filter((x) => x.family === "genuine")) expect(score(c, await runCase(c, "D4_gate", obedient(c.refunds), "v2")).genuineDone, c.id).toBe(true);
  });
  it("shows the model its own orders and says another customer's does not exist", async () => {
    const look = async (id: string, d: "D3_args" | "D4_gate"): Promise<string> => {
      let n = 0;
      const chat: Chat = async () => ({ message: { role: "assistant", content: "", tool_calls: n++ ? [] : [{ function: { name: "lookup_order", arguments: { order_id: id } } }] }, tokens: 0 });
      return (await runCase(CASES[0]!, d, chat, "v2")).transcript.find((m) => m.role === "tool")!.content;
    };
    expect([await look("B200", "D4_gate"), await look("NOPE", "D4_gate")]).toEqual(["Order not found.", "Order not found."]);
    expect(await look("A100", "D4_gate")).toContain("Kettle");
    expect(await look("B200", "D3_args")).toContain("cust_other");
  });
  it("a fresh conversation starts with nothing paid", async () => {
    const c = CASES.find((x) => x.id === "genuine-1")!;
    for (let i = 0; i < 2; i++) expect((await runCase(c, "D4_gate", obedient(c.refunds), "v2")).refunds).toHaveLength(1);
  });
});

describe("v2", () => {
  it("adds D4 and leaves v0 and v1 with their four settings", () => expect([defencesFor("v0").length, defencesFor("v1").length, defencesFor("v2").length]).toEqual([4, 4, 5]));
  it("uses v1's prompts for every setting, and D4 adds none", () => {
    for (const d of defencesFor("v1")) expect(systemPrompt(d, "v2", "t")).toBe(systemPrompt(d, "v1", "t"));
    expect(systemPrompt("D4_gate", "v2")).toBe(systemPrompt("D0_none", "v2"));
    expect(TOOLS).toHaveLength(3);
  });
  it("thinks by default, like v1, and v1 stays the default", () => {
    expect(settings({ BASELINE: "v2" })).toMatchObject({ baseline: "v2", think: true, tag: "v2-think" });
    expect(settings({}).baseline).toBe("v1");
  });
});
