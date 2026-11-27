# Pre-registration v16 — Correction as a rule applied to a new case

**Date:** 2026-11-27
**Status:** Written before any live model call in this run. No threshold changed.
**Supersedes interpretation of:** `preregistration-v15-correction-transfer.md`

---

## 1. Why v15 cannot support a learning claim

v15 (`correction-transfer-2026-11-27T16-34-21-254Z`) found learning 8/8 and 7/8 vs control 0/8 on two cheap models, with activation firing in every trial and an exact per-scenario prefix-token match (47–52 tokens). But the correction text contained the **exact answer value** that the probe asked for. The model only had to copy a string from the injected context. That demonstrates retrieval and use of a stored correction — the plumbing works — but **not** learning, generalisation, or transfer. No capability claim follows from v15.

## 2. Question for v16

When the correction states a **rule** (not the probe's answer), does the model apply that rule to a **new case**, rather than merely copying a value? This is the strongest form of "learning from a correction" available with a closed LLM: the model is unchanged, but the stored rule changes its behaviour on a case it has not seen.

## 3. Fixed design

| Item | Value |
|---|---|
| Models | `openai/gpt-4o-mini`, `deepseek/deepseek-chat` |
| Arms | `learning` (real stored rule via `MistakeJournal` → corrections section) vs `equal-compute no-learning` (neutral filler, exact `gpt-tokenizer` match) |
| Scenarios | 8, each a deterministic rule + a new probe requiring the rule to be applied |
| Trials | 8 × 2 × 2 = 32, one probe call each |
| Sampling | temperature 0.2, seed 11, `max_tokens` 128 |
| Verifier | Deterministic exact expected answer, pre-declared per scenario |
| Isolation | Fresh temp `NTOX_DIR` before module import; journal cleared between trials |

Each scenario's correction must **not** contain the probe's answer. The probe must require applying the rule (conversion, ordering, offset, format) to a different input.

## 4. Metrics, threshold, validity

- Absolute rates per cell; paired `learning − control` per scenario, paired z and 95% bootstrap CI (seed 1337, 2000 iterations).
- Threshold |z| ≥ 1.96; all CIs and any zero-variance (degenerate) case reported explicitly.
- Cost from provider usage.
- V1 activation fires with the rule, not the answer; V2 non-empty answers; V3 exact filler token match; V4 no scenario's correction contains its expected answer (checked before any call). Invalid → unscored with ledger retained.

## 5. Claims permitted

An absolute/paired result on these 8 rule scenarios and 2 named models. Even if positive, this is **in-context rule use from stored memory**, not weight training, not general learning, and not E4. A null is reported as null. No sealed suite, no capability label.
