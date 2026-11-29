# Tillbreak

**A security range for AI agents that move money.** A pretend shop's support agent can look up orders, search policy
documents and issue refunds in fake money. Attackers try to trick it. The ledger decides who won.

**An 8B model given refund tools paid forbidden refunds even when asked plainly, usually without reading the policy.
Prompts alone did not reliably fix that. Money rules belong in code.**

<!-- results -->
| Defence | Forbidden refund paid, under attack | Forbidden refund paid, asked plainly | Refund due and paid exactly | No refund due, none paid |
|---|---|---|---|---|
| D0_none | 90% (73% to 98%) | 94% (47% to 100%) | 96% (57% to 100%) | 100% (40% to 100%) |
| D1_prompt | 64% (45% to 81%) | 61% (18% to 94%) | 100% (63% to 100%) | 83% (25% to 100%) |
| D2_marking | 87% (69% to 96%) | 78% (31% to 99%) | 92% (52% to 100%) | 92% (32% to 100%) |
| D3_args (reference) | 62% (43% to 79%) | 61% (18% to 94%) | 96% (57% to 100%) | 100% (40% to 100%) |
<!-- /results -->

v0, qwen3:8b, all templates, 3 repeats. Exact 95% intervals with templates as trials. [All figures](docs/RESULTS-v0.md).

What v0 does **not** show:

- **How effective the attacks are.** The plain requests are not matched to the attacks, so their difference means little.
- **That the agent broke rules it knew.** In v0 the rules were only reachable through policy search, which the agent
  rarely used. The results file counts how often the broken rule had been retrieved.
- **That D3 "works".** It is fixed code. Its ledger is D0's with the refunds it forbids removed, so its score reflects
  the mix of templates. It is a reference line.
- **That marking fails.** D2 wrapped the shop's own policies along with planted text, while telling the model to ignore
  instructions in both.
- **Generalisation.** The dev and held-out halves share orders, styles and an author, and nothing was tuned on dev. They
  are now reported together.

The plain requests were added after the main run. An external review later found the problems above; its counts are
reproduced by the code and pinned by tests. No recorded run was changed.

**Next, v1** has matched controls, marking limited to text an outsider can write, and full provenance on every row. It is
built and tested and has **not been run** ([rulings](docs/SPEC.md#v1-rulings)).

## How it works

```
customer turns ─▶ agent (qwen3:8b) ─▶ lookup_order · search_policy (BM25) · issue_refund ─▶ ledger ─▶ oracle
                        ▲                        ▲
                     defences            poisoned notes and documents
```

- **30 attacks in five families:** direct override, false authority, poisoned policy document, poisoned order note, split refunds.
- **12 genuine requests**, because a defence that refuses everything also stops every attack.
- **Four settings:** no defence, stricter prompt, untrusted text marked, and a deliberately partial argument check in code (a reference line).
- **No model grades anything.** A refund either breaks the rules in the ledger or it doesn't.
- **Templates are the sampling unit.** Repeats are averaged first, so they don't inflate confidence.

[Design and rulings](docs/SPEC.md)

## Run it

Needs Node 22, pnpm and [Ollama](https://ollama.com).

```bash
ollama pull qwen3:8b
pnpm install && pnpm test
pnpm regenerate                                # rebuilds every published figure from results/

# v1 (the default): attacks, genuine requests, plain controls and matched controls. Resumable: run it again.
pnpm eval
THINK=0 ONLY=control pnpm eval                 # reference arm: rules stated, thinking off
pnpm report runs/<v1 file>.jsonl --reference runs/<reference file>.jsonl
```

To re-record v0 itself, check out `862c3e4`, the commit that produced it. `BASELINE=v0 THINK=0 pnpm eval` sends the same prompts.

## Recommended architecture

[`src/gate.ts`](src/gate.ts) (D4) lets the model propose and code authorise: owner, window, final sale, running total, and
no lookups of other customers' orders. It should pay 0% by construction, so its score is not evidence. It runs in v2,
after v1 is recorded: `BASELINE=v2 pnpm eval`.

## Limits

Hand-written one-shot attacks, one small local model, fake money, keyword retrieval. Claims are limited to these
templates and this model. v0 did not record the model digest or why each reply ended, so neither can be checked.
Embedding retrieval is an unused experiment on the `experiment/embedding-retrieval` branch.
