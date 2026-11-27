# Pre-registration v15 — Does a stored correction change a later answer?

**Date:** 2026-11-27
**Status:** Written before any live model call in this run. No threshold changed.
**Scope:** Product-behavior test, not a capability claim. Cheap models only.

---

## 1. Question

When a user corrects NTOX once, does the stored correction change the answer to a **later, differently phrased question** that needs the same fact — compared with spending the same context tokens on neutral filler?

This is the minimal test of "remembering that changes behavior". It is **not** a general learning claim, not weight training, and not E4.

## 2. Mechanism under test (real code path)

1. `NtoxCognitiveLayer.afterTurn({ correction: { topicKey, correction, wrongAnswer } })` → `MistakeJournal.add(...)` with source `user-correction`.
2. Later `beforeStep(probeQuestion)` → `MistakeJournal.buildMistakesContext(probeQuestion)` → retrieves by topic/word overlap → injects a `## Previous Corrections: Authoritative` section into `context.prompt`.
3. That prompt is sent to the model with the probe question.

**Activation beacon:** the `corrections` section must actually appear (`diagnostics.correctionIncluded === true`) and the prompt must contain the corrected value. If it does not fire, the trial is an activation failure, not evidence.

## 3. Fixed design

| Item | Value |
|---|---|
| Models | `openai/gpt-4o-mini`, `deepseek/deepseek-chat` |
| Arms | `learning` (real stored correction injected) vs `equal-compute no-learning` (neutral filler with the same `gpt-tokenizer` token count, no corrected value) |
| Scenarios | 8, each with a distinct arbitrary codename and a probe phrased differently from the correction |
| Trials | 8 scenarios × 2 arms × 2 models = 32, one probe model call each |
| Sampling | temperature 0.2, seed 11, `max_tokens` 128 |
| Prompt | Same system prompt and probe question in both arms; only the injected prefix differs |
| Verifier | Deterministic: answer contains the exact scenario codename (case-insensitive). No external verifier, no sealed suite |
| Isolation | Fresh temp `NTOX_DIR` set before importing any dist module; journal cleared between trials |

The control has the same number of model calls and the same injected token count; it differs only by not containing the corrected fact. This separates "the correction was used" from "the model merely had more context".

## 4. Metrics and threshold

- Absolute pass rate per cell; activation-failure and infra-failure counts disclosed.
- Per-task paired difference `learning − control`, paired z and 95% bootstrap CI (seed 1337, 2000 iterations) using shipped `src/evaluation/stats.ts`.
- Threshold |z| ≥ 1.96, as in every prior experiment.
- Cost in USD from provider-reported usage per call.

## 5. Stopping, validity, disclosure

- No early stopping; all 32 trials run.
- Validity gates before scoring: V1 (correction stored and activation beacon fires in every learning trial), V2 (non-empty model answers), V3 (filler token count equals learning-context token count exactly under `gpt-tokenizer`). Any failure → invalid and unscored, ledger retained.
- Empty model responses retried up to 2 times, charged and disclosed.
- Full cost ledger, trials, prompts (with codenames) and report written to `experiments/adaptive-runtime/results/<run-id>/`.

## 6. Claims permitted

Permitted: an absolute/paired result on these 8 scenarios and 2 named models, with activation evidence, and a statement of whether the stored correction changed answers.

Not permitted: "NTOX learns", generalisation, capability labels, sealed-suite claims, transfer claims. If null, say null. If positive, it is still a single-seed, two-model, eight-scenario observation that needs replication before anything is claimed.
