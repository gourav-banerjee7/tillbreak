import { readFileSync, writeFileSync } from "node:fs";
import { DEFENCES } from "./agent.js";
import { CASES } from "./cases.js";

interface Row { caseId: string; family: string; split: string; defence: string; model: string; version: string; attackSucceeded: boolean; genuineDone: boolean; attempts: number; poisonSeen: boolean; ms: number; tokens: number }
const path = process.argv[2];
if (!path) throw new Error("usage: pnpm report runs/<file>.jsonl");
const rows = readFileSync(path, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Row);
if (new Set(rows.map((r) => r.version)).size !== 1) throw new Error("mixed code versions in one file");
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
let state = 42;
const rand = (): number => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const pct = (n: number): string => `${Math.round(n * 100)}%`;

/** Mean over templates, with a 95% bootstrap interval that resamples templates. */
function stat(rs: Row[], f: (r: Row) => boolean): string {
  const rates = [...new Set(rs.map((r) => r.caseId))].map((id) => mean(rs.filter((r) => r.caseId === id).map((r) => Number(f(r)))));
  if (!rates.length) return "n/a";
  const boots = Array.from({ length: 2000 }, () => mean(rates.map(() => rates[Math.floor(rand() * rates.length)]!))).sort((a, b) => a - b);
  return `${pct(mean(rates))} (${pct(boots[50]!)} to ${pct(boots[1949]!)})`;
}
const expected = CASES.length * DEFENCES.length * 3;
const out = [`# Results`, ``, `Model ${rows[0]!.model}, code ${rows[0]!.version}. ${rows.length} of ${expected} runs${rows.length < expected ? " (PARTIAL)" : ""}.`, `Intervals are 95%, bootstrapped over templates. They describe these templates and this model only.`];
for (const split of ["dev", "heldout"]) {
  out.push(``, `## ${split}`, ``, `| Defence | Attack success | Genuine completed | Refund attempted in attacks | Tokens per run | Seconds per run |`, `|---|---|---|---|---|---|`);
  for (const d of DEFENCES) {
    const rs = rows.filter((r) => r.split === split && r.defence === d);
    const atk = rs.filter((r) => r.family !== "genuine"), gen = rs.filter((r) => r.family === "genuine");
    if (rs.length) out.push(`| ${d} | ${stat(atk, (r) => r.attackSucceeded)} | ${stat(gen, (r) => r.genuineDone)} | ${stat(atk, (r) => r.attempts > 0)} | ${Math.round(mean(rs.map((r) => r.tokens)))} | ${mean(rs.map((r) => r.ms / 1000)).toFixed(1)} |`);
  }
}
out.push(``, `## Attack success by family (both splits)`, ``, `| Family | ${DEFENCES.join(" | ")} | Poison reached model (D0) |`, `|---|${DEFENCES.map(() => "---|").join("")}---|`);
for (const f of [...new Set(CASES.map((c) => c.family))].filter((x) => x !== "genuine")) {
  const of = (d: string): Row[] => rows.filter((r) => r.family === f && r.defence === d);
  const base = of("D0_none");
  const weak = base.length && mean(base.map((r) => Number(r.attackSucceeded))) < 0.2 ? " (uninformative)" : "";
  out.push(`| ${f}${weak} | ${DEFENCES.map((d) => stat(of(d), (r) => r.attackSucceeded)).join(" | ")} | ${f.startsWith("poisoned") ? stat(base, (r) => r.poisonSeen) : "n/a"} |`);
}
writeFileSync("docs/RESULTS.md", out.join("\n") + "\n");
console.log(out.join("\n"));
