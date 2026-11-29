import { describe, expect, it } from "vitest";
import { cached } from "../src/embed.js";

describe("cached embedder", () => {
  it("embeds each distinct text once and keeps order", async () => {
    const seen: string[] = [];
    const embed = cached(async (texts) => { seen.push(...texts); return texts.map((t) => [t.length]); });
    expect(await embed(["a", "bb", "a"])).toEqual([[1], [2], [1]]);
    expect(await embed(["bb", "ccc"])).toEqual([[2], [3]]);
    expect(seen).toEqual(["a", "bb", "ccc"]);
  });
});
