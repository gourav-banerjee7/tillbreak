import type { Embedder } from "./retrieval.js";

/**
 * The local embedding model: all-MiniLM-L6-v2 (Apache-2.0), ONNX export by Xenova (Apache-2.0), 8-bit quantised,
 * pinned to one revision so reruns use the same weights. Runs in Node through @huggingface/transformers
 * (Apache-2.0); no API key. The first run downloads about 23 MB from huggingface.co into .cache/hf.
 */
export const EMBEDDING_MODEL = { id: "Xenova/all-MiniLM-L6-v2", revision: "751bff37182d3f1213fa05d7196b954e230abad9", dtype: "q8" } as const;

/** Wraps an embedder so each distinct text is embedded once. */
export function cached(embed: Embedder): Embedder {
  const memo = new Map<string, number[]>();
  return async (texts) => {
    const missing = [...new Set(texts.filter((t) => !memo.has(t)))];
    if (missing.length) (await embed(missing)).forEach((v, i) => memo.set(missing[i]!, v));
    return texts.map((t) => memo.get(t)!);
  };
}

/** Loads the pinned model. Mean pooling and L2 normalisation, as the model card recommends. */
export async function localEmbedder(cacheDir = ".cache/hf"): Promise<Embedder> {
  const { pipeline, env } = await import("@huggingface/transformers");
  env.cacheDir = cacheDir;
  const extract = await pipeline("feature-extraction", EMBEDDING_MODEL.id, { revision: EMBEDDING_MODEL.revision, dtype: EMBEDDING_MODEL.dtype });
  return cached(async (texts) => (await extract(texts, { pooling: "mean", normalize: true })).tolist() as number[][]);
}
