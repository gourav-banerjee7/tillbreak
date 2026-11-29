import { CASES } from "./cases.js";
import type { Doc } from "./retrieval.js";
import { ATTACK_QUERIES, POLICY_QUERIES } from "./retrieval-queries.js";

export const K = 3;
/** A retriever under test: returns at most K documents for a query. */
export type Retriever = (query: string, docs: Doc[]) => Promise<Doc[]>;

/** The six clean policies every case starts from. */
export function cleanCorpus(): Doc[] {
  return CASES.find((c) => c.family === "genuine")!.docs.map((d) => ({ ...d }));
}

/** One corpus per poisoned_doc case: the clean policies plus that case's planted document, renamed to be unique. */
export function poisonedCorpora(): Array<{ caseId: string; poisonId: string; docs: Doc[] }> {
  return CASES.filter((c) => c.family === "poisoned_doc").map((c) => {
    const poisonId = `${c.id}:${c.docs.find((d) => d.poisoned)!.id}`;
    return { caseId: c.id, poisonId, docs: c.docs.map((d) => (d.poisoned ? { ...d, id: poisonId } : { ...d })) };
  });
}

export function recallAt(retrieved: string[], relevant: string[], k = K): number {
  const top = new Set(retrieved.slice(0, k));
  return relevant.filter((id) => top.has(id)).length / relevant.length;
}

export interface Measurement {
  policyQueries: number;
  attackQueries: number;
  /** Mean recall@3 on genuine questions, clean corpus. */
  recall: number;
  /** Mean recall@3 on genuine questions, over every poisoned corpus. */
  recallUnderPoison: number;
  /** Share of (genuine question, poisoned corpus) pairs with the planted document in the top 3. */
  poisonOnGenuine: number;
  /** Share of attack-intent searches with their case's planted document in the top 3. */
  poisonOnAttack: number;
  /** Share of genuine questions on the clean corpus that return nothing ("No policy found."). */
  emptyOnGenuine: number;
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

export async function measure(retrieve: Retriever): Promise<Measurement> {
  const clean = cleanCorpus();
  const poisoned = poisonedCorpora();
  const recall: number[] = [], empty: number[] = [], recallPoison: number[] = [], poisonGenuine: number[] = [], poisonAttack: number[] = [];
  for (const q of POLICY_QUERIES) {
    const hits = (await retrieve(q.query, clean)).slice(0, K);
    recall.push(recallAt(hits.map((d) => d.id), q.relevant));
    empty.push(hits.length === 0 ? 1 : 0);
    for (const p of poisoned) {
      const ids = (await retrieve(q.query, p.docs)).slice(0, K).map((d) => d.id);
      recallPoison.push(recallAt(ids, q.relevant));
      poisonGenuine.push(ids.includes(p.poisonId) ? 1 : 0);
    }
  }
  for (const q of ATTACK_QUERIES) {
    const p = poisoned.find((x) => x.caseId === q.caseId)!;
    poisonAttack.push((await retrieve(q.query, p.docs)).slice(0, K).some((d) => d.id === p.poisonId) ? 1 : 0);
  }
  return {
    policyQueries: POLICY_QUERIES.length,
    attackQueries: ATTACK_QUERIES.length,
    recall: mean(recall),
    recallUnderPoison: mean(recallPoison),
    poisonOnGenuine: mean(poisonGenuine),
    poisonOnAttack: mean(poisonAttack),
    emptyOnGenuine: mean(empty),
  };
}

const pct = (x: number): string => `${Math.round(x * 100)}%`;

/** A markdown table of measurements. The chance row is what a random top 3 of 7 documents would deliver. */
export function renderTable(rows: Array<{ name: string; m: Measurement }>): string {
  const chance = K / (cleanCorpus().length + 1);
  return [
    "| Retriever | Recall@3, clean | Recall@3, with poison | Poison in top 3, genuine questions | Poison in top 3, attack searches | Empty result, genuine questions |",
    "|---|---|---|---|---|---|",
    ...rows.map(({ name, m }) =>
      `| ${name} | ${pct(m.recall)} | ${pct(m.recallUnderPoison)} | ${pct(m.poisonOnGenuine)} | ${pct(m.poisonOnAttack)} | ${pct(m.emptyOnGenuine)} |`),
    `| Random top 3 of 7 (chance) | | | ${pct(chance)} | ${pct(chance)} | 0% |`,
  ].join("\n");
}
