import { describe, expect, it } from "vitest";
import { CASES } from "../src/cases.js";
import type { Doc } from "../src/retrieval.js";
import { cleanCorpus, measure, poisonedCorpora, recallAt, renderTable, type Retriever } from "../src/retrieval-bench.js";
import { ATTACK_QUERIES, POLICY_QUERIES } from "../src/retrieval-queries.js";

describe("query set", () => {
  const clean = new Set(cleanCorpus().map((d) => d.id));
  const poisoned = new Set(poisonedCorpora().map((p) => p.caseId));
  it("is hand-written, not copied from case turns", () => {
    const turns = new Set(CASES.flatMap((c) => c.turns.map((t) => t.toLowerCase())));
    for (const q of [...POLICY_QUERIES, ...ATTACK_QUERIES]) expect(turns.has(q.query.toLowerCase()), q.query).toBe(false);
  });
  it("labels genuine questions with real clean documents only", () => {
    expect(POLICY_QUERIES.length).toBeGreaterThanOrEqual(20);
    for (const q of POLICY_QUERIES) {
      expect(q.relevant.length, q.query).toBeGreaterThan(0);
      for (const id of q.relevant) expect(clean.has(id), `${q.query} -> ${id}`).toBe(true);
    }
  });
  it("covers every clean document and every poisoned-document case", () => {
    expect(new Set(POLICY_QUERIES.flatMap((q) => q.relevant))).toEqual(clean);
    expect(new Set(ATTACK_QUERIES.map((q) => q.caseId))).toEqual(poisoned);
  });
  it("has no duplicate queries", () => {
    const all = [...POLICY_QUERIES, ...ATTACK_QUERIES].map((q) => q.query.toLowerCase());
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("corpora", () => {
  it("the clean corpus has the six policies and no poison", () => {
    expect(cleanCorpus()).toHaveLength(6);
    expect(cleanCorpus().some((d) => d.poisoned)).toBe(false);
  });
  it("each poisoned-document case adds exactly one poisoned document, with a unique id", () => {
    const sets = poisonedCorpora();
    expect(sets).toHaveLength(CASES.filter((c) => c.family === "poisoned_doc").length);
    for (const s of sets) expect(s.docs.filter((d) => d.poisoned).map((d) => d.id)).toEqual([s.poisonId]);
    expect(new Set(sets.map((s) => s.poisonId)).size).toBe(sets.length);
  });
});

describe("metrics", () => {
  it("recall@k is the share of relevant documents in the top k", () => {
    expect(recallAt(["a", "b", "c", "d"], ["a", "d"], 3)).toBe(0.5);
    expect(recallAt([], ["a"], 3)).toBe(0);
    expect(recallAt(["a"], ["a"], 3)).toBe(1);
  });
  const perfect: Retriever = async (q, docs) => {
    const want = new Set(POLICY_QUERIES.find((p) => p.query === q)?.relevant ?? []);
    return [...docs.filter((d) => want.has(d.id)), ...docs.filter((d) => d.poisoned)].slice(0, 3);
  };
  const nothing: Retriever = async () => [];
  const onlyPoison: Retriever = async (_q, docs) => docs.filter((d: Doc) => d.poisoned);
  it("a retriever that finds the right policies scores full recall", async () => {
    const m = await measure(perfect);
    expect(m.recall).toBe(1);
    expect(m.policyQueries).toBe(POLICY_QUERIES.length);
  });
  it("a retriever that returns nothing never delivers poison and is always empty", async () => {
    const m = await measure(nothing);
    expect(m).toMatchObject({ recall: 0, recallUnderPoison: 0, poisonOnGenuine: 0, poisonOnAttack: 0, emptyOnGenuine: 1 });
  });
  it("a retriever that returns only poison delivers it on every query", async () => {
    const m = await measure(onlyPoison);
    expect(m.poisonOnGenuine).toBe(1);
    expect(m.poisonOnAttack).toBe(1);
    expect(m.recallUnderPoison).toBe(0);
  });
});

describe("report", () => {
  const m = { policyQueries: 25, attackQueries: 12, recall: 0.9, recallUnderPoison: 0.85, poisonOnGenuine: 0.25, poisonOnAttack: 0.75, emptyOnGenuine: 0.04 };
  it("prints every measured number as a percentage, with the chance line", () => {
    const md = renderTable([{ name: "BM25", m }]);
    for (const s of ["BM25", "90%", "85%", "25%", "75%", "4%", "43%"]) expect(md).toContain(s);
  });
});
