export interface Doc {
  id: string;
  text: string;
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

/** Turns texts into vectors, one per text, in order. */
export type Embedder = (texts: string[]) => Promise<number[][]>;

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error(`vector lengths differ: ${a.length} and ${b.length}`);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Every document ranked by cosine similarity to the query, best first. Ties keep corpus order. */
export async function embeddingRanking(query: string, docs: Doc[], embed: Embedder): Promise<Doc[]> {
  const [q, ...vs] = await embed([query, ...docs.map((d) => d.text)]);
  return docs
    .map((doc, i) => ({ doc, score: cosine(q!, vs[i]!) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.doc);
}

/** Embedding search: always returns k documents (no similarity cut-off; see docs/RETRIEVAL.md). */
export async function embeddingSearch(query: string, docs: Doc[], embed: Embedder, k = 3): Promise<Doc[]> {
  return (await embeddingRanking(query, docs, embed)).slice(0, k);
}

/** Reciprocal rank fusion (Cormack et al., 2009): score = sum of 1 / (k + rank), rank from 1. Ties keep first appearance. */
export function rrf(rankings: string[][], k = 60): Array<{ id: string; score: number }> {
  const scores = new Map<string, number>();
  for (const list of rankings) list.forEach((id, i) => scores.set(id, (scores.get(id) ?? 0) + 1 / (k + i + 1)));
  return [...scores].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

/** Hybrid search: RRF over BM25's positive-score ranking and the full embedding ranking. */
export async function hybridSearch(query: string, docs: Doc[], embed: Embedder, k = 3): Promise<Doc[]> {
  const byId = new Map(docs.map((d) => [d.id, d]));
  const lists = [bm25Ranking(query, docs), await embeddingRanking(query, docs, embed)].map((l) => l.map((d) => d.id));
  return rrf(lists).slice(0, k).map((x) => byId.get(x.id)!);
}
