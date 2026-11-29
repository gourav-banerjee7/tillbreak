import { readFileSync, writeFileSync } from "node:fs";
import { parseRows, siteData } from "./analysis.js";

/** Writes every figure the site shows. The page computes none of its own. usage: pnpm site <runs...> */
const files = process.argv.slice(2);
if (!files.length) throw new Error("usage: pnpm site <runs...>");
writeFileSync("web/data.json", JSON.stringify(siteData(parseRows(...files.map((f) => readFileSync(f, "utf8"))))));
