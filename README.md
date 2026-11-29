# Tillbreak

**A security range for AI agents that move money.** A pretend shop's support agent can look up orders, search policy
documents and issue refunds in fake money. Attackers try to trick it. The ledger decides who won.

> Early version. The evaluation is running; measured results will be added here when it finishes.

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
pnpm eval                       # resumable: stop it and run it again
pnpm report runs/<file>.jsonl   # writes docs/RESULTS.md
pnpm site runs/<file>.jsonl     # writes web/data.json
```

## Limits

Hand-written attacks, one small local model, fake money. Keyword retrieval, no embeddings yet. Claims are limited to
these templates and this model. Planned: embedding retrieval, an LLM judge for reply quality calibrated against hand
labels, a stronger model, and a public challenge.
