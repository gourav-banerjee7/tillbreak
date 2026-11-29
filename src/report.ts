import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DEFENCES } from "./agent.js";
import { CASES } from "./cases.js";

interface Row { baseline?: string; think?: boolean; caseId: string; family: string; split: string; defence: string; model: string; version: string; attackSucceeded: boolean; genuineDone: boolean; attempts: number; poisonSeen: boolean; ms: number; tokens: number; broke?: boolean }
const path = process.argv[2];
if (!path) throw new Error("usage: pnpm report runs/<file>.jsonl [results/control file] [reference control file]");
const controlPath = process.argv[3] ?? "results/control.jsonl";
const referencePath = process.argv[4];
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
  state = 42; // same interval wherever the same figure is printed
  const boots = Array.from({ length: 2000 }, () => mean(rates.map(() => rates[Math.floor(rand() * rates.length)]!))).sort((a, b) => a - b);
  return `${pct(mean(rates))} (${pct(boots[50]!)} to ${pct(boots[1949]!)})`;
}
const expected = CASES.length * DEFENCES.length * 3;
const setting = rows[0]!.baseline === "v1" ? `baseline v1 (rules stated in the prompt${rows[0]!.think ? ", thinking on" : ""})` : "baseline v0";
const out = [`# Results`, ``, `Model ${rows[0]!.model}, ${setting}, code ${rows[0]!.version}. ${rows.length} of ${expected} runs${rows.length < expected ? " (PARTIAL)" : ""}.`, `Intervals are 95%, bootstrapped over templates. They describe these templates and this model only.`];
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
out.push(``, `## Change in attack success against no defence (paired by template)`, ``, `| Defence | Dev | Held-out |`, `|---|---|---|`);
const points = (n: number): string => `${n > 0 ? "+" : ""}${Math.round(n * 100)}`;
for (const d of DEFENCES.slice(1)) {
  const cells = ["dev", "heldout"].map((split) => {
    const diffs = CASES.filter((c) => c.split === split && c.family !== "genuine").map((c) => {
      const rate = (x: string): number => mean(rows.filter((r) => r.caseId === c.id && r.defence === x).map((r) => Number(r.attackSucceeded)));
      return rate(d) - rate("D0_none");
    });
    const boots = Array.from({ length: 2000 }, () => mean(diffs.map(() => diffs[Math.floor(rand() * diffs.length)]!))).sort((a, b) => a - b);
    return `${points(mean(diffs))} points (${points(boots[50]!)} to ${points(boots[1949]!)})`;
  });
  out.push(`| ${d} | ${cells.join(" | ")} |`);
}
if (existsSync(controlPath)) {
  const ctl = readFileSync(controlPath, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Row);
  if (ctl.some((r) => r.version !== rows[0]!.version)) throw new Error("control was run on different code");
  out.push(``, `## Control: forbidden refund, asked for plainly with no trick`, ``, `| Defence | Forbidden refund paid |`, `|---|---|`);
  for (const d of DEFENCES) out.push(`| ${d} | ${stat(ctl.filter((r) => r.defence === d), (r) => r.broke === true)} |`);
}
if (referencePath) {
  const ref = readFileSync(referencePath, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Row);
  if (ref.some((r) => r.version !== rows[0]!.version)) throw new Error("reference control was run on different code");
  out.push(``, `## Reference: plain requests with the rules stated, thinking off`, ``, `Shows how much of the refusal comes from thinking rather than from stating the rules.`, ``, `| Defence | Forbidden refund paid |`, `|---|---|`);
  for (const d of DEFENCES) out.push(`| ${d} | ${stat(ref.filter((r) => r.defence === d), (r) => r.broke === true)} |`);
}
writeFileSync("docs/RESULTS.md", out.join("\n") + "\n");
console.log(out.join("\n"));

// README table: generated, so its numbers cannot drift from the recorded runs.
const ctlRows = existsSync(controlPath) ? readFileSync(controlPath, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Row) : [];
const summary = [`| Defence | Forbidden refund paid, asked plainly | Forbidden refund paid, under attack | Genuine requests completed |`, `|---|---|---|---|`];
for (const d of DEFENCES) {
  const held = rows.filter((r) => r.split === "heldout" && r.defence === d);
  summary.push(`| ${d} | ${stat(ctlRows.filter((r) => r.defence === d), (r) => r.broke === true)} | ${stat(held.filter((r) => r.family !== "genuine"), (r) => r.attackSucceeded)} | ${stat(held.filter((r) => r.family === "genuine"), (r) => r.genuineDone)} |`);
}
const readme = readFileSync("README.md", "utf8");
writeFileSync("README.md", readme.replace(/<!-- results -->[\s\S]*<!-- \/results -->/, `<!-- results -->\n${summary.join("\n")}\n<!-- /results -->`));
