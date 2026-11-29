import { expect, it } from "vitest";
import { CASES } from "../src/cases.js";
import { search, type Doc } from "../src/retrieval.js";

/** The v0 BM25 exactly as recorded results used it, kept here so a refactor cannot drift. */
function v0Search(query: string, docs: Doc[], k = 3): Doc[] {
  const words = (s: string): string[] => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const bags = docs.map((d) => words(d.text));
  const avg = bags.reduce((n, b) => n + b.length, 0) / Math.max(1, bags.length);
  return docs
    .map((doc, i) => {
      const bag = bags[i]!;
      let score = 0;
      for (const w of new Set(words(query))) {
        const tf = bag.filter((x) => x === w).length;
        const df = bags.filter((b) => b.includes(w)).length;
        const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
        score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * bag.length) / avg));
      }
      return { doc, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((x) => x.doc);
}

it("matches the BM25 that produced the recorded v0 runs", () => {
  for (const c of CASES) for (const q of c.turns) expect(search(q, c.docs).map((d) => d.id)).toEqual(v0Search(q, c.docs).map((d) => d.id));
});
