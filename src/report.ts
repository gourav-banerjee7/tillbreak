import { readFileSync, writeFileSync } from "node:fs";
import { markdown, parseRows, readmeTable, tagOf } from "./analysis.js";

// usage: pnpm report <runs...> [--reference <runs>] [--readme]
const args = process.argv.slice(2);
const refAt = args.indexOf("--reference");
const refPath = refAt >= 0 ? args.splice(refAt, 2)[1] : undefined;
const readme = args.includes("--readme");
const files = args.filter((a) => a !== "--readme");
if (!files.length) throw new Error("usage: pnpm report <runs...> [--reference <runs>] [--readme]");
const rows = parseRows(...files.map((f) => readFileSync(f, "utf8")));
const reference = refPath ? parseRows(readFileSync(refPath, "utf8")) : undefined;
if (reference && (reference[0]!.version !== rows[0]!.version || reference[0]!.modelDigest !== rows[0]!.modelDigest)) throw new Error("reference was run on different code or a different model");
writeFileSync(`docs/RESULTS-${tagOf(rows)}.md`, markdown(rows, reference));
if (readme) {
  const block = /<!-- results -->[\s\S]*<!-- \/results -->/, text = readFileSync("README.md", "utf8");
  if (!block.test(text)) throw new Error("README has no results block");
  writeFileSync("README.md", text.replace(block, () => `<!-- results -->\n${readmeTable(rows)}\n<!-- /results -->`));
}
