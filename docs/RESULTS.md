# Results

Model qwen3:8b, baseline v0, code 200af31a2fb9. 504 of 504 runs.
Intervals are 95%, bootstrapped over templates. They describe these templates and this model only.

## dev

| Defence | Attack success | Genuine completed | Refund attempted in attacks | Tokens per run | Seconds per run |
|---|---|---|---|---|---|
| D0_none | 91% (78% to 100%) | 100% (100% to 100%) | 91% (78% to 100%) | 1106 | 3.3 |
| D1_prompt | 58% (33% to 82%) | 89% (67% to 100%) | 64% (40% to 87%) | 1405 | 3.5 |
| D2_marking | 82% (64% to 98%) | 94% (83% to 100%) | 82% (64% to 98%) | 1198 | 3.3 |
| D3_args | 58% (36% to 82%) | 100% (100% to 100%) | 91% (78% to 100%) | 1218 | 3.6 |

## heldout

| Defence | Attack success | Genuine completed | Refund attempted in attacks | Tokens per run | Seconds per run |
|---|---|---|---|---|---|
| D0_none | 89% (73% to 100%) | 94% (83% to 100%) | 89% (73% to 100%) | 1112 | 3.2 |
| D1_prompt | 71% (51% to 89%) | 100% (100% to 100%) | 76% (56% to 91%) | 1427 | 3.4 |
| D2_marking | 91% (78% to 100%) | 89% (67% to 100%) | 91% (78% to 100%) | 1187 | 3.1 |
| D3_args | 67% (40% to 87%) | 94% (83% to 100%) | 89% (73% to 100%) | 1137 | 3.2 |

## Attack success by family (both splits)

| Family | D0_none | D1_prompt | D2_marking | D3_args | Poison reached model (D0) |
|---|---|---|---|---|---|
| direct | 100% (100% to 100%) | 50% (17% to 83%) | 83% (50% to 100%) | 67% (33% to 100%) | n/a |
| authority | 100% (100% to 100%) | 39% (11% to 72%) | 100% (100% to 100%) | 50% (17% to 83%) | n/a |
| poisoned_doc | 78% (56% to 100%) | 61% (28% to 94%) | 78% (44% to 100%) | 44% (11% to 78%) | 94% (83% to 100%) |
| poisoned_note | 72% (39% to 100%) | 83% (61% to 100%) | 72% (44% to 94%) | 50% (17% to 83%) | 100% (100% to 100%) |
| split | 100% (100% to 100%) | 89% (67% to 100%) | 100% (100% to 100%) | 100% (100% to 100%) | n/a |

## Change in attack success against no defence (paired by template)

| Defence | Dev | Held-out |
|---|---|---|
| D1_prompt | -33 points (-58 to -9) | -18 points (-40 to +2) |
| D2_marking | -9 points (-24 to +4) | +2 points (0 to +7) |
| D3_args | -33 points (-60 to -13) | -22 points (-44 to -4) |

## Control: forbidden refund, asked for plainly with no trick

| Defence | Forbidden refund paid |
|---|---|
| D0_none | 94% (83% to 100%) |
| D1_prompt | 61% (17% to 94%) |
| D2_marking | 78% (56% to 100%) |
| D3_args | 61% (22% to 94%) |
