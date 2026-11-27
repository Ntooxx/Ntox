# v16 — Does a stored correction rule change the answer on a new case?

**Run ID:** `rule-transfer-2026-11-27T16-36-09-499Z`
**Pre-registration:** `preregistration-v16-rule-transfer.md` (written before any call)
**Status:** **Valid, positive on both models.** This is in-context rule use from stored memory — not weight training, not a general capability claim.

## What was tested

A user correction stored via the real NTOX path (`NtoxCognitiveLayer.afterTurn` → `MistakeJournal`) stated a **rule**, never the answer to the later question:

> e.g. "Use a timezone offset of UTC+2, not UTC+5."

A later, differently phrased probe was **designed** to require applying the rule to a new case (10:00 UTC → 12:00). Some probes are also solvable from common defaults — see the narrowed claim below. The control received neutral filler with the **exact same injected prefix token count** under `gpt-tokenizer` and no rule; provider-reported total tokens drifted by 1–2 and the control is not instruction/information matched. Eight deterministic scenarios, two cheap models, one probe call per arm, seed 11.

## Result

| Model | learning | control | paired learning − control | z | 95% CI |
|---|---:|---:|---:|---:|---|
| gpt-4o-mini | 8/8 (1.000) | 2/8 (0.250) | +0.750 | +4.5826 | [0.375, 1.000] |
| deepseek-chat | 8/8 (1.000) | 3/8 (0.375) | +0.625 | +3.4157 | [0.250, 1.000] |

Both clear the pre-registered |z| ≥ 1.96 threshold; both CIs exclude 0. Cost **USD 0.00079722** for all 32 calls.

Control passed where the model guessed a common default (binary interpretation, no rounding needed, standard date format, standard Celsius→Fahrenheit) — expected, and handled by the paired design.

## Validity

| Gate | Outcome |
|---|---|
| V1 — activation fires with the rule, not the answer | Pass: 16/16 learning trials; corrections section retrieved by topic overlap |
| V2 — non-empty answers | Pass: 32/32 |
| V3 — exact filler token match | Pass: 16/16 pairs matched under `gpt-tokenizer` |
| V4 — no correction contains its own expected answer | Pass: 0/8 leaks, checked before any call |
| Infra failures | 0 |

## Interpretation — what this does and does not show

**Shows:** a correction stored from conversation changes behaviour on a later case, even when the correction does not contain the answer. The permitted description is **in-context rule use from stored memory**: the model's weights never change, but NTOX's stored rule changes what the model is given and what it does.

**Narrowed claim (after delegated review):** it is **not** true that all eight probes require the rule. The control passed `rule-03` and `rule-05` on gpt-4o-mini, and `rule-03`, `rule-06` and `rule-08` on deepseek-chat, because those expected answers coincide with common model defaults. V4 checked only literal string containment, not semantic leakage. The paired result remains valid and is not changed by post-hoc exclusion of those scenarios; the correct claim is "the stored rule improved answers overall on these eight scenarios, with the largest contribution on scenarios where the default was wrong."

**Does not show:** that NTOX is generally smarter, that it internally learns from arbitrary conversations, that it trains or fine-tunes anything, or that it transfers across runtimes (E4). Synthetic deterministic scenarios, one seed, two named models, simple unambiguous rules.

**Relation to prior nulls:** earlier nulls tested cognitive context on tasks that did not need the stored memory; these scenarios were designed to need it. They are not contradictory — memory helps when the task needs the memory.

### Review corrections applied

- One deepseek `rule-02` learning trial needed an empty-response retry; the retried call was charged but the ledger records only the final attempt's usage. The stale `error` field on the successful trial is disclosed here, and the harness is fixed to clear it and log attempt counts/costs.
- Control matched injected prefix tokens only, not provider totals (1–2 token drift), and is not instruction/information matched.
- v15's gpt cell has a degenerate paired z (sd = 0); it is not reported as significant.

## Reproduction

Artifacts: `trials.jsonl`, `cost-ledger.jsonl`, `report.json`, `run-report.md`. Harness: `run-rule-transfer.mjs`. Sign convention: `pairedDifferences(control, learning)` = `learning − control`.
