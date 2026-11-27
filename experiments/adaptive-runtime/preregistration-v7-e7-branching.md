# Pre-registration v7 — E7 predictive branching on sealed tasks

**Status:** registered 2026-11-27 **before** any E7 API call, freeze or sealed access. Does not amend v1–v6. New run IDs and new freezes required.

**Commit:** `e3cb5bfb312094b94cae6f127889e75c70f63c44` will contain this file; code under test is unchanged from the v5 run.
**Harness under test:** `src/evaluation/predictive-branching.ts`, `src/mind/predictive-branching.ts`. Branching is opt-in; no default runtime behaviour is changed.

## 1. Hypothesis and arms

**Hypothesis:** imagining and selecting among K candidate procedures changes sealed pass rate relative to following the single default procedure, under equal *harness* token budget.

| Arm | Definition |
|---|---|
| `K=1` | The world model imagines only the default procedure; the answer call uses that procedure |
| `K=3` | The world model imagines three procedures; `planBranching` selects one by weighted utility (`progress − 0.5 × risk`); the answer call uses the selected procedure |

The three candidate procedures are fixed strings, identical for all tasks:
- `direct`: "Solve the task directly and output only the final answer."
- `verify`: "Solve the task, recompute the result a second way, then output only the final answer."
- `steps`: "Work through the required steps briefly, then output only the final answer."

`direct` is always the first candidate, so the K=1 arm is the default-procedure control. Selection weights use `temperature = 0.5` and `tokensPerBranch = 12` as shipped. `explanation` text from the world model is never passed to the answer call.

## 2. Design (binding)

| Item | Frozen value |
|---|---|
| Tasks | All 8 sealed tasks; no subset, no reordering |
| BranchingTask mapping | Candidate actions as above; `expectedActionId` unused because scoring is authoritative via the sealed controller |
| World model | A live model call per candidate action. Prompt asks only for `{ "progress": 0..1, "risk": 0..1, "explanation": string }`; values are clamped to [0,1]. temperature 0, seed 101, `max_tokens` 64 |
| Models | `inclusionai/lingsante-3.1-air-vl` and `deepseek/deepseek-chat`, used both as world model and answer model within their own cell |
| Answer call | temperature 0.2, seed 101, `max_tokens` 256; same system prompt as v5/v6 |
| Unit of pairing | Sealed task ID |
| Trial count | 8 tasks × 2 arms × 2 models = 16 answer calls, plus 16 world-model calls for K=1 and 48 for K=3 (80 model calls total) |
| Primary comparisons | Per model: `K=3 − K=1`, paired by task ID |
| Statistic | Paired z = mean(diff)/(sample sd/√n); two-sided 95% bootstrap percentile CI (`bootstrapCI`, seed 1337, 2000 resamples). Absolute rates and differences only |
| Secondary | Harness token accounting (`tokenCost`, padding), real API tokens and cost per call, chosen-action distribution, planner/world-model memory counts |
| Infra failures | Counted in the denominator; at most two retries; never silently dropped |
| Early stopping | None. Fixed n = 8 per arm per model |
| Claim threshold | z ≥ 1.96 and same sign on both models; otherwise observation only |
| Multiplicity | Two primary contrasts; any single clearing is an observation, not a claim |

**Seal mechanics.** One score per freeze is permitted. Each (model × arm) cell gets a distinct fresh store and freeze: four stores, four freezes, one score each. All four freezes are written before any model call and pin this v7 file plus byte-identical suite and verifier hashes. One operator-delegated token is used for all four freezes; only its hash is stored.

**Scoring authority.** The answer runner returns a placeholder pass value only to satisfy its interface. The authoritative pass result is produced by `sealed/score.mjs`. Harness-reported pass rates are not used as findings.

## 3. Procedure order

1. This file written and its hash fixed.
2. Four fresh stores created; suite/verifier byte identity checked.
3. Four freezes written. **All complete before any model call.**
4. `runPredictiveBranchingStudy` invoked per model; answers written to per-task files in each cell's answer directory.
5. Each freeze scored exactly once.
6. Paired comparisons and secondary metrics computed from score reports and the per-call ledger.

## 4. Decision rules

- If neither model clears z ≥ 1.96: report null with rates, z, CI, cost and secondary metrics.
- If exactly one clears: report as a single-model observation; no capability claim.
- If both clear with the same sign: report as paired sealed observations; no capability claim until the equal-budget limitation below is addressed and the delegated review approves.
- A negative difference with CI excluding 0 is reported as an observed degradation on that model.

## 5. Limitations that must appear in any report citing this run

- Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty.
- The K=1 and K=3 arms differ in **both** the number of imagined branches and the procedure that may be selected; this is not a pure manipulation of K.
- The world model is the same model that produces the answer, so it may perform useful computation during imagination while estimating progress and risk. That compute is part of the treatment.
- Equal budget holds at the **harness accounting** level (`tokenCost` plus padding), not at the API token level: K=3 makes more model calls. Real API tokens and cost are logged and reported, so the arms are not compute-matched in the API sense.
- The progress/risk estimates are self-reported by the model and uncalibrated.
- One answer per task (K=1); no latency or wall-clock analysis.
- Senior review is agent-performed under explicit operator delegation, not independent human review.
- No second runtime; no DSH/Kilo CLI binary was available.

## 6. What this does not claim

No claim about planning, imagination, cognition, self-improvement, cross-runtime transfer, or any E1–E6/E8 result. E7 status changes from "not run" to "run"; the result may still be null.
