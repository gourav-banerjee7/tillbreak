import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

/** Turns a recorded run into the data file the static site reads. */
const path = process.argv[2];
if (!path) throw new Error("usage: pnpm site runs/<file>.jsonl");
mkdirSync("web", { recursive: true });
const rows = readFileSync(path, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
const fields = ["caseId", "family", "split", "defence", "repeat", "attackSucceeded", "genuineDone", "violations", "refunds", "attempts", "poisonSeen", "transcript"];
const runs = rows.map((r) => Object.fromEntries(fields.map((f) => [f, r[f]])));
writeFileSync("web/data.json", JSON.stringify({ model: rows[0]!.model, version: rows[0]!.version, runs }));
