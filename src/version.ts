import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

/** Hash of the code that decides what a run does: every source file this process could load, except reporting. */
const REPORTING = ["analysis.ts", "report.ts", "site.ts", "stats.ts", "version.ts"];
export function codeVersion(dir = new URL("./", import.meta.url)): string {
  const hash = createHash("sha256");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts") && !REPORTING.includes(x)).sort())
    hash.update(f).update("\0").update(readFileSync(new URL(f, dir))).update("\0");
  return hash.digest("hex").slice(0, 12);
}

/** Every recorded line of one file must come from the same code, model build and settings. */
export function assertSame(row: object, expected: object): void {
  for (const [k, v] of Object.entries(expected)) {
    const got = (row as Record<string, unknown>)[k];
    if (got !== v) throw new Error(`recorded run has ${k}=${String(got)}, this run has ${String(v)}. Use a new OUT file.`);
  }
}
