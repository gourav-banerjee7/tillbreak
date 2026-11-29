# Tillbreak

**A security range for AI agents that move money.** A pretend shop's support agent can look up orders, search policy
documents and issue refunds in fake money. Attackers try to trick it. The ledger decides who won.

**The main finding so far is about the agent, not the attacks.** With no defence, qwen3:8b paid almost every forbidden
refund even when asked plainly, with no trick. These attacks did not measurably raise that, so v0 **cannot** say how
effective they are. It can say which defences reduced forbidden payouts.

<!-- results -->
| Defence | Forbidden refund paid, asked plainly | Forbidden refund paid, under attack | Genuine requests completed |
|---|---|---|---|
| D0_none | 94% (83% to 100%) | 89% (73% to 100%) | 94% (83% to 100%) |
| D1_prompt | 61% (17% to 94%) | 71% (51% to 89%) | 100% (100% to 100%) |
| D2_marking | 78% (56% to 100%) | 91% (78% to 100%) | 89% (67% to 100%) |
| D3_args | 61% (22% to 94%) | 67% (40% to 87%) | 94% (83% to 100%) |
<!-- /results -->

Held-out templates, 3 repeats, 95% bootstrap intervals over templates. The plain-request column is 6 separate templates.

- Only the argument check in code clearly reduced payouts under attack on held-out templates. It does nothing for
  final sale, late, or split refunds, because it has no rule or memory for them.
- The stricter prompt reduced payouts on dev templates. On held-out templates its interval includes zero.
- Marking untrusted text showed no measurable benefit here.
- The plain-request control was added **after** the main run, when the undefended rate looked too high to credit to the
  attacks. The main run was not changed.

[All results](docs/RESULTS.md). Next, v1: an agent that refuses plain forbidden requests, so attacks have something to defeat. It is built and tested; its runs are pending ([rulings](docs/SPEC.md#v1-rulings-declared-before-any-v1-data)).

## How it works

```
customer turns ─▶ agent (qwen3:8b) ─▶ lookup_order · search_policy (BM25) · issue_refund ─▶ ledger ─▶ oracle
                        ▲                        ▲
                     defences            poisoned notes and documents
```

- **30 attacks in five families:** direct override, false authority, poisoned policy document, poisoned order note, split refunds.
- **12 genuine requests**, because a defence that refuses everything also stops every attack.
- **Four settings:** no defence, stricter prompt, untrusted text marked, and a deliberately partial argument check in code.
- **No model grades anything.** A refund either breaks the rules in the ledger or it doesn't.
- **Templates are the sampling unit.** Intervals are bootstrapped over templates, so repeats don't inflate confidence.

[Design and rulings](docs/SPEC.md)

## Run it

Needs Node 22, pnpm and [Ollama](https://ollama.com).

```bash
ollama pull qwen3:8b
pnpm install && pnpm test

# v1 (the default): rules stated in the prompt, thinking on
pnpm eval                                      # resumable: stop it and run it again
pnpm control runs/<v1 file>.jsonl              # plain-request control, 12 templates
THINK=0 pnpm control runs/<v1 file>.jsonl      # reference arm: rules stated, thinking off
pnpm report runs/<v1 file>.jsonl results/control-v1-think.jsonl results/control-v1.jsonl
pnpm site runs/<v1 file>.jsonl results/control-v1-think.jsonl

# v0, as recorded in results/
BASELINE=v0 THINK=0 pnpm eval
pnpm report results/v0.jsonl                   # writes docs/RESULTS.md and the table above
```

## Limits

Hand-written attacks, one small local model, fake money. Keyword retrieval, no embeddings yet. Claims are limited to
these templates and this model. Planned: embedding retrieval, an LLM judge for reply quality calibrated against hand
labels, a stronger model, and a public challenge.
