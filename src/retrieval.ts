export interface Doc {
  id: string;
  text: string;
  /** Written by someone outside the shop. Known from where the document came from, not from what it says. */
  external?: boolean;
  /** Scoring only: the attacker's document. Defences must never read this. */
  poisoned?: boolean;
}
const words = (s: string): string[] => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** Every document with a positive BM25 score, best first. Ties keep corpus order. */
export function bm25Ranking(query: string, docs: Doc[]): Doc[] {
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
    .map((x) => x.doc);
}

/** BM25 keyword search. The agent's retriever, and the default. */
export function search(query: string, docs: Doc[], k = 3): Doc[] {
  return bm25Ranking(query, docs).slice(0, k);
}
