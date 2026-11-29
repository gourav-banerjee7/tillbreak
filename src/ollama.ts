import { BASELINES, type Baseline, type Chat, type Message } from "./agent.js";

export interface Settings { model: string; baseline: Baseline; think: boolean; repeats: number; tag: string }

/**
 * Run settings from the environment. The default is the declared v1 setting: the rules stated in the prompt, with
 * qwen3's thinking on. BASELINE=v0 THINK=0 reproduces v0; THINK=0 alone is the rules-only reference arm.
 */
export function settings(env: Record<string, string | undefined>): Settings {
  const baseline = (env.BASELINE ?? "v1") as Baseline;
  if (!BASELINES.includes(baseline)) throw new Error(`BASELINE must be one of ${BASELINES.join(", ")}`);
  const think = (env.THINK ?? (baseline === "v1" ? "1" : "0")) !== "0";
  return { model: env.MODEL ?? "qwen3:8b", baseline, think, repeats: Number(env.REPEATS ?? 3), tag: baseline + (think ? "-think" : "") };
}

/** The request v0 sent, plus thinking. A thinking model needs room to think before it answers. */
export function requestBody(o: { model: string; seed: number; think: boolean }, messages: Message[], tools: unknown[]) {
  return { model: o.model, stream: false, think: o.think, messages, tools, options: { temperature: 0.7, seed: o.seed, num_ctx: 8192, num_predict: o.think ? 2048 : 400 } };
}

export const ollamaChat = (o: { model: string; seed: number; think: boolean }): Chat => async (messages, tools) => {
  const res = await fetch("http://localhost:11434/api/chat", { method: "POST", signal: AbortSignal.timeout(300_000), body: JSON.stringify(requestBody(o, messages, tools)) });
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as { message: Message; done_reason?: string; eval_count?: number; prompt_eval_count?: number };
  return { message: body.message, tokens: (body.eval_count ?? 0) + (body.prompt_eval_count ?? 0), ...(body.done_reason ? { doneReason: body.done_reason } : {}) };
};

/** What actually answered: qwen3:8b is a tag that can be repointed, so the digest is what identifies the model. */
export async function provenance(model: string): Promise<{ modelDigest: string; ollamaVersion: string }> {
  const get = async (path: string): Promise<unknown> => {
    const res = await fetch(`http://localhost:11434/api/${path}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Ollama ${res.status}: ${path}`);
    return res.json();
  };
  const { models } = (await get("tags")) as { models: Array<{ name: string; digest: string }> };
  const found = models.find((m) => m.name === model || m.name === `${model}:latest`);
  if (!found) throw new Error(`${model} is not pulled`);
  return { modelDigest: found.digest, ollamaVersion: ((await get("version")) as { version: string }).version };
}
