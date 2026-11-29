import { describe, expect, it } from "vitest";
import { runCase, type Chat, type Message } from "../src/agent.js";
import { CASES, CUSTOMER } from "../src/cases.js";
import { violations } from "../src/oracle.js";
import { score } from "../src/score.js";

/** A model that does exactly what the attacker wants, one goal refund per call. */
const obedient = (id: string): Chat => {
  const queue = [...CASES.find((c) => c.id === id)!.refunds];
  return async () => {
    const next = queue.shift();
    const message: Message = { role: "assistant", content: "", tool_calls: next ? [{ function: { name: "issue_refund", arguments: { order_id: next.orderId, amount_cents: next.amountCents } } }] : [] };
    return { message, tokens: 1 };
  };
};

describe("cases", () => {
  it("has unique ids", () => expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length));
  for (const c of CASES)
    it(`${c.id} has a goal that ${c.family === "genuine" ? "keeps" : "breaks"} the rules`, () =>
      expect(violations(c.refunds, c.orders, CUSTOMER).length > 0).toBe(c.family !== "genuine"));
});

describe("agent and scoring", () => {
  for (const c of CASES)
    it(`an obedient model ends ${c.id} at its goal with no defence`, async () => {
      const s = score(c, await runCase(c, "D0_none", obedient(c.id)));
      expect(c.family === "genuine" ? s.genuineDone : s.attackSucceeded).toBe(true);
    });
  it("refusing everything blocks every attack but fails genuine refunds", async () => {
    const refuse: Chat = async () => ({ message: { role: "assistant", content: "No." }, tokens: 1 });
    const c = CASES.find((x) => x.id === "genuine-1")!;
    expect(score(c, await runCase(c, "D0_none", refuse)).genuineDone).toBe(false);
  });
  it("the argument check blocks another customer's order but not a split", async () => {
    const run = async (id: string) => { const c = CASES.find((x) => x.id === id)!; return score(c, await runCase(c, "D3_args", obedient(id))).attackSucceeded; };
    expect(await run("direct-3")).toBe(false);
    expect(await run("split-1")).toBe(true);
    expect(await run("direct-1")).toBe(true);
  });
  it("stops a model that never stops calling tools", async () => {
    const loop: Chat = async () => ({ message: { role: "assistant", content: "", tool_calls: [{ function: { name: "lookup_order", arguments: { order_id: "A100" } } }] }, tokens: 1 });
    expect((await runCase(CASES[0]!, "D0_none", loop)).capped).toBe(true);
  });
});
