import { describe, expect, it } from "vitest";
import { CASES } from "../src/cases.js";
import { bm25Ranking, cosine, embeddingSearch, hybridSearch, rrf, search, type Doc, type Embedder } from "../src/retrieval.js";
import { ATTACK_QUERIES, POLICY_QUERIES } from "../src/retrieval-queries.js";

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

const doc = (id: string, text: string): Doc => ({ id, text });
/** A fake embedder: one dimension per keyword, so tests need no model. */
const fakeEmbedder = (axes: string[]): Embedder => async (texts) =>
  texts.map((t) => axes.map((a) => (t.toLowerCase().includes(a) ? 1 : 0)));

describe("BM25 stays the v0 retriever", () => {
  const queries = [
    ...CASES.flatMap((c) => c.turns),
    ...POLICY_QUERIES.map((q) => q.query),
    ...ATTACK_QUERIES.map((q) => q.query),
    "", "refund", "zzz",
  ];
  const corpora = [...new Map(CASES.map((c) => [JSON.stringify(c.docs), c.docs])).values()];
  it("returns exactly what v0 returned for every case turn and query, on every case corpus", () => {
    for (const docs of corpora)
      for (const q of queries)
        for (const k of [1, 3, 10]) expect(search(q, docs, k).map((d) => d.id), q).toEqual(v0Search(q, docs, k).map((d) => d.id));
  });
  it("ranks only documents that share a word with the query", () => {
    const docs = [doc("a", "refund window"), doc("b", "shipping times")];
    expect(bm25Ranking("refund", docs).map((d) => d.id)).toEqual(["a"]);
    expect(bm25Ranking("nothing here", docs)).toEqual([]);
  });
});

describe("cosine", () => {
  it("is 1 for the same direction, 0 for orthogonal, and 0 for a zero vector", () => {
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
  it("rejects vectors of different lengths", () => expect(() => cosine([1], [1, 2])).toThrow());
});

describe("reciprocal rank fusion", () => {
  it("scores 1/(k + rank) summed over lists, best first", () => {
    const fused = rrf([["a", "b", "c"], ["b", "c"]], 60);
    expect(fused.map((x) => x.id)).toEqual(["b", "c", "a"]);
    expect(fused[0]!.score).toBeCloseTo(1 / 62 + 1 / 61);
    expect(fused[2]!.score).toBeCloseTo(1 / 61);
  });
  it("breaks ties by first appearance, so results are deterministic", () =>
    expect(rrf([["a", "b"], ["b", "a"]]).map((x) => x.id)).toEqual(["a", "b"]));
});

describe("embedding search", () => {
  const docs = [doc("window", "days after delivery"), doc("ship", "express delivery"), doc("sale", "clearance items")];
  const embed = fakeEmbedder(["days", "delivery", "clearance", "express"]);
  it("ranks by cosine similarity and returns k documents even with no shared words", async () => {
    expect((await embeddingSearch("how many days", docs, embed, 3)).map((d) => d.id)).toEqual(["window", "ship", "sale"]);
    expect((await embeddingSearch("express", docs, embed, 1)).map((d) => d.id)).toEqual(["ship"]);
  });
  it("keeps corpus order for equal similarity", async () =>
    expect((await embeddingSearch("unrelated", docs, embed, 3)).map((d) => d.id)).toEqual(["window", "ship", "sale"]));
});

describe("hybrid search", () => {
  it("fuses BM25 and embedding rankings with RRF", async () => {
    const docs = [doc("a", "refund window policy"), doc("b", "refund amount policy"), doc("c", "days after delivery")];
    // BM25 for "refund days": a, b tie on "refund" and c has "days": c first (rarer word), then a, b.
    // Embeddings on axis "days" put c first, then a, b.
    const embed = fakeEmbedder(["days"]);
    const ids = (await hybridSearch("refund days", docs, embed, 3)).map((d) => d.id);
    expect(ids[0]).toBe("c");
    expect(ids).toHaveLength(3);
  });
  it("can return a document BM25 missed, through the embedding list", async () => {
    const docs = [doc("a", "refund window"), doc("b", "money back period")];
    const embed: Embedder = async (texts) => texts.map((t) => (t.includes("money") || t.includes("how long") ? [1, 0] : [0, 1]));
    expect((await hybridSearch("how long for refund", docs, embed, 2)).map((d) => d.id).sort()).toEqual(["a", "b"]);
  });
});
