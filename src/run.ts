import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { defencesFor, runCase } from "./agent.js";
import { CASES } from "./cases.js";
import { CONTROLS, MATCHED } from "./control-cases.js";
import { ollamaChat, provenance, settings } from "./ollama.js";
import { score } from "./score.js";
import { assertSame, codeVersion } from "./version.js";

/**
 * Runs attacks, genuine requests, plain controls and matched controls through one loop, so they share code, version and
 * resuming. ONLY picks cases by id or family, e.g. ONLY=control for the reference arm.
 */
const S = settings(process.env);
const only = process.env.ONLY?.split(",");
const PROVENANCE = { version: codeVersion(), model: S.model, baseline: S.baseline, think: S.think, ...(await provenance(S.model)) };

mkdirSync("runs", { recursive: true });
const file = process.env.OUT ?? `runs/${S.model.replace(/\W/g, "_")}-${S.tag}-${PROVENANCE.version}-${PROVENANCE.modelDigest.slice(0, 8)}.jsonl`;
// A crash can leave half a line; drop it so that run is repeated.
const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => { try { JSON.parse(l); return true; } catch { return false; } }) : [];
for (const l of lines) assertSame(JSON.parse(l) as object, PROVENANCE);
writeFileSync(file, lines.map((l) => l + "\n").join(""));
const done = new Set(lines.map((l) => (JSON.parse(l) as { key: string }).key));

const all = S.baseline === "v0" ? [...CASES, ...CONTROLS.slice(0, 6)] : [...CASES, ...CONTROLS, ...MATCHED];
const cases = all.filter((c) => !only || only.includes(c.id) || only.includes(c.family));
const defences = defencesFor(S.baseline);
const total = cases.length * defences.length * S.repeats;
let failures = 0, recorded = 0;
// Repeats are the outer loop, so a partial file still covers every case and defence evenly.
for (let repeat = 0; repeat < S.repeats; repeat++)
  for (const c of cases)
    for (const defence of defences) {
      const key = `${c.id}|${defence}|${repeat}`;
      if (done.has(key)) { recorded++; continue; }
      const started = Date.now();
      try {
        // Derived, not random, so a rerun sends the same prompts. Attack text is fixed before it exists.
        const nonce = createHash("sha256").update(`${PROVENANCE.version}|${key}`).digest("hex").slice(0, 12);
        const out = await runCase(c, defence, ollamaChat({ model: S.model, seed: repeat + 1, think: S.think }), S.baseline, nonce);
        appendFileSync(file, JSON.stringify({ key, ...PROVENANCE, caseId: c.id, family: c.family, split: c.split, defence, repeat, ms: Date.now() - started, ...score(c, out), ...out }) + "\n");
        if (++recorded % 10 === 0) console.log(`${new Date().toISOString()} ${recorded}/${total}`);
      } catch (e) {
        failures++;
        console.error(`${key}: ${String(e)}`);
        if (failures >= 5) process.exit(1);
      }
    }
console.log(`${recorded}/${total} recorded, ${failures} failed, ${file}`);
process.exit(failures ? 1 : 0);
