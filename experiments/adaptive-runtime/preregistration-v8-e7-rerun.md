# Pre-registration v8 — E7 rerun with a valid branch-selection treatment

**Status:** registered 2026-11-27 **before** any v8 API call, freeze or sealed access. Does not amend v1–v7. New run IDs and new freezes required.

**Code commit:** `afd93909d99c908d3c7b026adf2f98de3d7a63f5` will contain this file; no `src/` change from the v7 run.
**Reason for rerun:** in v7, all 32 lingsante world-model estimates were unparseable and fell back to 0.5/0.5, so its K=3 candidates tied and `planBranching` chose `direct` by tie-break; deepseek also chose `direct` on every task. The K=3 arm never changed procedure, so v7 did not test branch-based selection. This rerun tightens the world-model output contract and adds pre-scoring validity gates.

## 1. Hypothesis and arms

**Hypothesis:** imagining and selecting among K candidate procedures changes sealed pass rate relative to following the single default procedure.

| Arm | Definition |
|---|---|
| `K=1` | World model imagines only `direct`; answer call uses `direct` |
| `K=3` | World model imagines `direct`, `verify`, `steps`; `planBranching` selects by weighted utility (`progress − 0.5 × risk`, temperature 0.5); answer call uses the selected procedure |

Procedures are the same fixed strings as v7, unchanged:
- `direct`: "Solve the task directly and output only the final answer."
- `verify`: "Solve the task, recompute the result a second way, then output only the final answer."
- `steps`: "Work through the required steps briefly, then output only the final answer."

`explanation` text from the world model is never passed to the answer call.

## 2. Design (binding)

| Item | Frozen value |
|---|---|
| Tasks | All 8 sealed tasks; no subset, no reordering |
| World-model output | Exactly two decimal numbers separated by a comma: `progress,risk`, each clamped to [0,1]. Parsed by the first regex match of two numbers in the response text. temperature 0, seed 101, `max_tokens` 16 |
| Raw-text logging | First 200 characters of every world-model response logged to the cost ledger for audit |
| Models | `inclusionai/lingsante-3.1-air-vl` and `deepseek/deepseek-chat` |
| Answer call | temperature 0.2, seed 101, `max_tokens` 256; same system prompt as v5–v7 |
| Unit of pairing | Sealed task ID |
| Trial count | 8 × 2 × 2 = 16 answer tasks; 64 world imaginations |
| Primary comparison | Per model: `K=3 − K=1`, paired by task ID |
| Statistic | Paired z = mean(diff)/(sample sd/√n); two-sided 95% bootstrap percentile CI (`bootstrapCI`, seed 1337, 2000 resamples). Absolute rates only |
| Secondary | Parse rate, candidate-score differentiation, chosen-action distribution, harness token accounting, real API tokens and cost, retry counts |
| Infra failures | Empty-content responses retried up to two times, each charged and logged as `empty_response_retry`; counted as failed attempts in the denominator. No silent drops |
| Early stopping | None for treatment. Validity gates below may stop the run **before scoring** |
| Claim threshold | z ≥ 1.96 and same sign on both models; otherwise observation only |
| Multiplicity | Two primary contrasts; a single clearing is an observation, not a claim |

## 3. Pre-scoring validity gates (binding)

Both gates are evaluated after all model calls and **before** any `score.mjs score` invocation:

- **V1 — parse reliability:** total unparseable world estimates ≤ 2 of 64. If exceeded, the run is **invalid**; no score is requested and no result is reported.
- **V2 — genuine selection:** for at least one task per model, the three K=3 candidate scores are not all identical (so `planBranching` selected among differentiated scores rather than by its declared tie-break). If not met, the run is **invalid** as a test of branch selection; no score is requested.

An invalid run is written up as an availability/validity finding, not as a null result and not as evidence about branching.

**Seal mechanics.** As in v7: four fresh stores, four freezes, one score each. All freezes are written before any model call and pin this v8 file plus byte-identical suite and verifier hashes. One operator-delegated token; only its hash is stored.

**Scoring authority.** The answer runner returns a placeholder pass value only to satisfy the harness interface. The sealed controller is the only authority on pass/fail.

## 4. Procedure order

1. This file written and its hash fixed.
2. Four fresh stores created; byte identity checked.
3. Four freezes written. **All complete before any model call.**
4. `runPredictiveBranchingStudy` invoked per model; answers written to per-task files.
5. V1 and V2 evaluated. If either fails, stop without scoring and write an invalid-run report.
6. If both pass, each freeze scored exactly once; paired statistics and secondary metrics computed.

## 5. Decision rules

- If either validity gate fails: report invalid run with full call ledger; no paired result; no claim.
- If both gates pass and neither model clears z ≥ 1.96: report null with rates, z, CI, cost and secondary metrics.
- If one model clears: single-model observation only.
- If both clear with the same sign: paired sealed observations; still no capability claim until the delegated review approves and the equal-budget limitation is addressed.
- A negative difference with CI excluding 0 is reported as an observed degradation on that model.

## 6. Limitations that must appear in any report citing this run

- Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty.
- V2 establishes differentiated scores, not that a non-default procedure was selected; if `direct` still wins on every task, the result is a genuine selection of the default, not proof that alternatives are equivalent.
- The arms differ in both branch count and the procedure that may be selected; this is not a pure manipulation of K.
- The world model is the same model that answers; imagination compute is part of the treatment.
- Equal budget holds at harness accounting level, not API token level; K=3 makes more model calls.
- Progress and risk estimates are self-reported and uncalibrated.
- One answer per task (K=1); no latency analysis.
- Senior review is agent-performed under explicit operator delegation, not independent human review.
- No second runtime; no DSH/Kilo CLI binary is wired to this experiment.

## 7. What this does not claim

No claim about planning, imagination, cognition, self-improvement, cross-runtime transfer, or any E1–E6/E8 result. E7 status can change to "run, null" only if both validity gates pass; otherwise it remains "run with a degenerate/invalid treatment".
