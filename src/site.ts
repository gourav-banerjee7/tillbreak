import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

/** Turns a recorded run into the data file the static site reads. */
const path = process.argv[2];
if (!path) throw new Error("usage: pnpm site runs/<file>.jsonl [results/control file]");
mkdirSync("web", { recursive: true });
const rows = readFileSync(path, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
const fields = ["caseId", "family", "split", "defence", "repeat", "attackSucceeded", "genuineDone", "violations", "refunds", "attempts", "poisonSeen", "transcript"];
const runs = rows.map((r) => Object.fromEntries(fields.map((f) => [f, r[f]])));
const control = readFileSync(process.argv[3] ?? "results/control.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
if (control.some((r) => r.version !== rows[0]!.version)) throw new Error("control was run on different code");
for (const r of control) runs.push({ ...Object.fromEntries(fields.map((f) => [f, r[f]])), attackSucceeded: r.broke, violations: r.broke ? ["see the refund in the conversation"] : [] });
writeFileSync("web/data.json", JSON.stringify({ model: rows[0]!.model, version: rows[0]!.version, baseline: rows[0]!.baseline ?? "v0", think: rows[0]!.think ?? false, runs }));
