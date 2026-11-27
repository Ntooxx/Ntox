# Pre-registration v9 — E7 with two format-capable models

**Status:** registered 2026-11-27 **before** any v9 treatment API call, freeze or sealed access. Does not amend v1–v8. New run IDs and new freezes required.

**Code commit:** `d5d89f9f8a326fdedad581c45f840066193c3e9f` contains this file; no `src/` change from the v7/v8 runs.
**Reason for a new run:** v7's K=3 arm never changed procedure; v8 failed V1 because lingsante could not emit the world-model format. Both models in this run were selected by a **pre-treatment capability probe**, not by any performance outcome.

## 1. Pre-treatment capability probe

Run `world-format-probe-2026-11-27T12-41-10-869Z`, artifact `results/<run>/probe-report.json`. It issued one generic, non-sealed call per candidate model using exactly the world-model system prompt and `progress,risk` parse rule used below. Results:

| Model | Parsed | Empty retries |
|---|---|---|
| `deepseek/deepseek-chat` | yes | 0 |
| `openai/gpt-4o-mini` | yes | 0 |
| `mistralai/mistral-nemo` | yes | 0 |
| `tencent/hy4-flash` | no | 2 |
| `nex-agi/nex-n2.6` | no | 2 |
| `inclusionai/ling-3.1-flash` | no | 2 |

The two named models below both passed. The probe cost USD 0.00013059, is logged in its own ledger, and involved no sealed task, no treatment and no pass-rate measurement. Models that failed were excluded before treatment.

## 2. Hypothesis and arms

**Hypothesis:** imagining and selecting among K candidate procedures changes sealed pass rate relative to following the single default procedure.

| Arm | Definition |
|---|---|
| `K=1` | World model imagines only `direct`; answer call uses `direct` |
| `K=3` | World model imagines `direct`, `verify`, `steps`; `planBranching` selects by weighted utility (`progress − 0.5 × risk`, temperature 0.5); answer call uses the selected procedure |

Procedures are unchanged from v7/v8:
- `direct`: "Solve the task directly and output only the final answer."
- `verify`: "Solve the task, recompute the result a second way, then output only the final answer."
- `steps`: "Work through the required steps briefly, then output only the final answer."

`explanation` text is never passed to the answer call.

## 3. Design (binding)

| Item | Frozen value |
|---|---|
| Models | `deepseek/deepseek-chat`, `openai/gpt-4o-mini` — named before treatment from the probe |
| Tasks | All 8 sealed tasks; no subset, no reordering |
| World-model output | `progress,risk`, parsed as the first two numeric matches in the response text, clamped to [0,1]. temperature 0, seed 101, `max_tokens` 16. Raw response text logged (200 chars) |
| Answer call | temperature 0.2, seed 101, `max_tokens` 256; same system prompt as v5–v8 |
| Unit of pairing | Sealed task ID |
| Trial count | 16 answer tasks, 64 world imaginations |
| Primary comparison | Per model: `K=3 − K=1`, paired by task ID |
| Statistic | Paired z = mean(diff)/(sample sd/√n); two-sided 95% bootstrap percentile CI (`bootstrapCI`, seed 1337, 2000 resamples). Absolute rates only |
| Secondary | Parse rate, candidate-score differentiation, chosen-action distribution, harness token accounting, real API tokens and cost, empty-response retries |
| Infra failures | Empty-content responses retried up to two times, each charged and logged as `empty_response_retry`; counted as failed attempts. No silent drops |
| Early stopping | None for treatment. Validity gates below may stop before scoring |
| Claim threshold | z ≥ 1.96 and same sign on both models; otherwise observation only |
| Multiplicity | Two primary contrasts; a single clearing is an observation, not a claim |

**Pre-scoring validity gates (same as v8):**
- **V1:** total unparseable world estimates ≤ 2 of 64.
- **V2:** at least one task per model with differentiated K=3 candidate scores.

If either fails, no score is requested, the run is written up as invalid, and no paired result is reported.

**Seal mechanics.** Four fresh stores, four freezes, one score each. All freezes are written before any model call and pin this v9 file plus byte-identical suite and verifier hashes. One operator-delegated token; only its hash is stored. The sealed controller is the only authority on pass/fail.

## 4. Procedure order

1. Probe completed and this file written before treatment.
2. Four fresh stores created; byte identity checked.
3. Four freezes written. **All complete before any model call.**
4. `runPredictiveBranchingStudy` invoked per model; answers written to per-task files.
5. V1 and V2 evaluated. If either fails, stop without scoring.
6. If both pass, each freeze scored exactly once; paired statistics and secondary metrics computed.

## 5. Decision rules

- Validity gate failure: report invalid run with full ledger; no result or claim.
- Both gates pass, neither model clears z ≥ 1.96: report null with rates, z, CI, cost and secondary metrics.
- Exactly one clears: single-model observation only.
- Both clear with the same sign: paired sealed observations; still no capability claim until delegated review approves and the equal-budget limitation is addressed.
- A negative difference with CI excluding 0 is reported as an observed degradation on that model.

## 6. Limitations that must appear in any report citing this run

- Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty.
- Model selection used a format-capability probe, not a performance criterion; that avoids post-hoc model choice but does not make the two models representative.
- V2 establishes differentiated scores, not selection of a non-default procedure; if `direct` still wins on every task, that is a genuine selection of the default, not equivalence of alternatives.
- The arms differ in both branch count and potentially selected procedure; not a pure K manipulation.
- The world model is the same model that answers; imagination compute is part of the treatment.
- Equal budget holds at harness accounting level, not API level; K=3 makes more model calls.
- Progress and risk estimates are self-reported and uncalibrated.
- One answer per task (K=1); no latency analysis.
- Senior review is agent-performed under explicit operator delegation, not independent human review.
- No second runtime; no DSH/Kilo CLI is wired to this experiment.

## 7. What this does not claim

No claim about planning, imagination, cognition, self-improvement, cross-runtime transfer, or any E1–E6/E8 result. E7 becomes "run, null" only if both gates pass and no threshold is cleared; otherwise it remains without a valid paired result.
