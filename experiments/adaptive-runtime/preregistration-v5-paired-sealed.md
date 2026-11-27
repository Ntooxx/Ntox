# Pre-registration v5 — paired sealed baseline

**Status:** registered 2026-11-27 **before** any v5 API call, freeze or sealed access. This file does not amend v1–v4. It defines a new run with new run IDs and new freezes. Changing it after a run requires a new run ID, new freezes and a documented reason.

**Commit:** `46d423fd1218c7df288f6c51be2c4ef6491708bb`
**Baseline manifest:** `experiments/adaptive-runtime/baseline/manifest.json` (Node/npm/OS recorded there).
**Models:** `inclusionai/lingsante-3.1-air-vl` and `deepseek/deepseek-chat`. Both were used in earlier selection/sealed runs; their exact provider IDs are recorded in the run ledger.

---

## 1. Problem this experiment closes

The two existing sealed confirmations are single 0–8 counts with no paired baseline (`seal-e9c642b1`: 6/8 deepseek-chat; `seal-628f045b`: 3/8 lingsante). A single count cannot be interpreted as an effect. This experiment adds a paired `kernel-only` arm on the same sealed tasks so each count has a within-task comparator.

## 2. Hypothesis and arms

**Primary hypothesis:** on the sealed suite, the injected cognitive context changes the pass rate relative to the same model without it.

| Arm | Definition |
|---|---|
| `kernel-only` | No cognitive context injected. Policy and prompt are otherwise identical to `cognitive` |
| `cognitive` | The same fixed cognitive context used in v4, generated once by `createCognitiveLayer` with `cognitionEnabled: true, strategyEnabled: true`, all store flags false, and prepended to the user message |

The only difference between arms is the presence of the cognitive-context prefix. No tools, no retrieval, no durable stores and no learning are enabled in either arm.

**Selection basis, disclosed:** lingsante was selected on a six-model screening E1 paired z of +1.5275 and deepseek-chat on a confirmatory E1 paired z of +0.4237. Neither cleared the 1.96 threshold. No threshold is lowered and no selection history is discarded.

## 3. Design (binding)

| Item | Frozen value |
|---|---|
| Tasks | All 8 sealed tasks (`seal-01`…`seal-08`); no subset |
| Attempts per task | K = 1 (one answer per task per arm; a second score of the same freeze is refused by the controller) |
| Model generation seed | 101, identical in both arms (same as v4) |
| Sampling | temperature 0.2, `max_tokens` 256, identical in both arms |
| Unit of pairing | Task ID. Each arm's pass vector is aligned by task ID before differencing |
| Trial count | 8 tasks × 2 arms × 2 models = 32 API calls, all logged |
| Primary comparison | Per model: `cognitive − kernel-only` paired pass@1 difference |
| Primary statistic | Paired z = mean(diffs) / (sample sd(diffs) / sqrt(n)) over task-level 0/1 pass differences; two-sided 95% bootstrap percentile CI from `dist/evaluation/stats.js` (`bootstrapCI`, seed 1337, 2000 resamples) — the same estimator used in E1/E2, made explicit here |
| Metric form | Absolute rates and absolute differences only. No relative percentages |
| Secondary | API tokens, API-reported cost per call, infrastructure failures, per-task outcomes |
| Infrastructure failures | Counted in the denominator; retried at most twice before being counted. Never silently dropped |
| Early stopping | None. Fixed n = 8 per arm per model |
| Sealed access | Freezes written before any answer is generated; each freeze scored exactly once after its answers exist. No sealed task is read during diagnosis, proposal or stopping |
| Claim threshold | z ≥ 1.96 **and** the same-signed result on the second model, before any capability claim |
| Multiplicity | Exactly two pre-registered primary comparisons (one per model). No other sealed contrast is treated as primary |

**Seal mechanics.** `sealed/score.mjs` permits one score per freeze. Therefore each (model × arm) cell gets a **distinct fresh sealed store** and its own freeze: four stores, four freezes, one score each. All four freezes pin this v5 file, and the four `suite.json` / `verify.mjs` copies are verified byte-identical (hashes recorded in the report) before any freeze. Pairing is by task ID across the two freezes of the same model. This preserves the one-score-per-freeze invariant; it does not re-score any earlier freeze.

**Token.** One operator-delegated seal token is generated before the first freeze and reused for all four freezes; only its SHA-256 hash is written to artifacts. The token is never stored in the repository.

## 4. Procedure order

1. This file is written and its hash is fixed.
2. Four fresh stores are created from the reviewed source suite; suite/verifier hashes are checked for byte identity across all four.
3. Four freezes are written, each pinning this file. **All freezes complete before any model call.**
4. Answers are generated per cell with the frozen generation settings.
5. Each freeze is scored exactly once, in task order, out of process.
6. A paired report is computed from the four score reports and the per-call cost ledger.

## 5. Decision rules

- If neither model clears z ≥ 1.96: report null for both, with absolute rates, z, CI, cost and per-task outcomes. No capability claim.
- If exactly one model clears: report it as a single-model sealed observation; it does **not** meet the two-model replication rule and does not support a capability claim.
- If both clear with the same sign: report both with full statistics; still no capability claim without the equal-compute control in this sealed setting and a completed senior review.
- A negative paired difference with a CI excluding 0 is reported as an observed degradation on that model, not as a credit and not generalised.

## 6. Limitations that must appear in any report citing this run

- Eight hand-constructed deterministic tasks; language-model solvability and difficulty were never validated. These tasks test careful deterministic manipulation, not general coding ability.
- One answer per task (K=1), unlike the K=3 selection design; the paired estimate is coarser.
- The cognitive context is a single fixed prefix generated once, not a per-task adaptive state. No memory, sleep, evolution or branching mechanism is exercised.
- Output token counts can differ between arms; this is reported, not hidden. Latency and memory store size are not analysed.
- The senior review is agent-performed under explicit operator delegation and is recorded as such in every artifact. It is not an independent human review.
- No cross-runtime arm exists. No DSH/Kilo CLI binary was available; this experiment does not test transfer.

## 7. What this pre-registration does not claim

No claim about cognition, memory gating, sleep consolidation, harness evolution, counterfactual attribution fidelity, predictive branching, self-modification safety, cross-runtime transfer, or any result from E2–E8. This experiment only supplies a paired sealed comparator for the existing 6/8 and 3/8 observations.
