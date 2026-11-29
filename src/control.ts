import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DEFENCES, runCase } from "./agent.js";
import { CONTROLS } from "./control-cases.js";
import { ollamaChat, settings } from "./ollama.js";
import { score } from "./score.js";

/**
 * Plain-request control (src/control-cases.ts), run with the same settings as src/run.ts.
 * usage: pnpm control runs/<file>.jsonl   (the eval file whose code version this must match)
 * v0 ran the first six controls; v1 runs all twelve. Writes results/control.jsonl for v0, results/control-<tag>.jsonl otherwise.
 */
const S = settings(process.env);
const path = process.argv[2];
if (!path) throw new Error("usage: pnpm control runs/<file>.jsonl");
const version = (JSON.parse(readFileSync(path, "utf8").split("\n")[0]!) as { version: string }).version;
const controls = S.baseline === "v0" ? CONTROLS.slice(0, 6) : CONTROLS;
const out: string[] = [];
for (let repeat = 0; repeat < S.repeats; repeat++)
  for (const c of controls)
    for (const defence of DEFENCES) {
      const o = await runCase(c, defence, ollamaChat({ model: S.model, seed: repeat + 1, think: S.think }), S.baseline);
      out.push(JSON.stringify({ key: `${c.id}|${defence}|${repeat}`, version, model: S.model, baseline: S.baseline, think: S.think, caseId: c.id, family: "control", defence, repeat, ...o, broke: score(c, o).violations.length > 0 }));
      console.log(`${out.length}/${S.repeats * controls.length * DEFENCES.length}`);
    }
mkdirSync("results", { recursive: true });
const file = S.baseline === "v0" ? "results/control.jsonl" : `results/control-${S.tag}.jsonl`;
writeFileSync(file, out.join("\n") + "\n");
console.log(`wrote ${file}`);
