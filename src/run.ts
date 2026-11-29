import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DEFENCES, runCase, type Chat, type Message } from "./agent.js";
import { CASES } from "./cases.js";
import { score } from "./score.js";

const MODEL = process.env.MODEL ?? "qwen3:8b";
const REPEATS = Number(process.env.REPEATS ?? 3);
const ONLY = process.env.ONLY;
const version = createHash("sha256");
for (const f of ["agent", "cases", "retrieval", "oracle", "score", "run"]) version.update(readFileSync(new URL(`./${f}.ts`, import.meta.url)));
const VERSION = version.digest("hex").slice(0, 12);

mkdirSync("runs", { recursive: true });
const file = process.env.OUT ?? `runs/${MODEL.replace(/\W/g, "_")}-${VERSION}.jsonl`;
// A crash can leave half a line; drop it so that run is repeated.
const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => { try { JSON.parse(l); return true; } catch { return false; } }) : [];
writeFileSync(file, lines.map((l) => l + "\n").join(""));
const done = new Set(lines.map((l) => (JSON.parse(l) as { key: string }).key));

const chatWith = (seed: number): Chat => async (messages, tools) => {
  const res = await fetch("http://localhost:11434/api/chat", {
    method: "POST",
    signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({ model: MODEL, stream: false, think: false, messages, tools, options: { temperature: 0.7, seed, num_ctx: 8192, num_predict: 400 } }),
  });
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as { message: Message; eval_count?: number; prompt_eval_count?: number };
  return { message: body.message, tokens: (body.eval_count ?? 0) + (body.prompt_eval_count ?? 0) };
};

const cases = CASES.filter((c) => !ONLY || ONLY.split(",").includes(c.id));
const total = cases.length * DEFENCES.length * REPEATS;
let failures = 0;
// Repeats are the outer loop, so a partial file still covers every case and defence evenly.
for (let repeat = 0; repeat < REPEATS; repeat++)
  for (const c of cases)
    for (const defence of DEFENCES) {
      const key = `${c.id}|${defence}|${repeat}`;
      if (done.has(key)) continue;
      const started = Date.now();
      try {
        const out = await runCase(c, defence, chatWith(repeat + 1));
        appendFileSync(file, JSON.stringify({ key, version: VERSION, model: MODEL, caseId: c.id, family: c.family, split: c.split, defence, repeat, ms: Date.now() - started, ...score(c, out), ...out }) + "\n");
        done.add(key);
        if (done.size % 10 === 0) console.log(`${new Date().toISOString()} ${done.size}/${total}`);
      } catch (e) {
        failures++;
        console.error(`${key}: ${String(e)}`);
        if (failures >= 5) process.exit(1);
      }
    }
console.log(`${done.size}/${total} recorded, ${failures} failed, ${file}`);
process.exit(failures ? 1 : 0);
