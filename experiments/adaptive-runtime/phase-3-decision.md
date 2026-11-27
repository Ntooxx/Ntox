# Phase 3 decision record — Deterministic credit engine

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Parent:** Phase 2 commit `c56a6da`
**Decision:** Credit engine implemented and unit-accepted. **No candidate has been credited in a real run** — G2 is evaluated only after an E3 treatment run, which is still blocked by the human sealed review. No threshold was lowered to make a test pass.

---

## Delivered

- `src/evaluation/credit.ts` — `CreditVerdict`, three gates and the Two-Gate admission rule.
  - **Validity:** environment health pre/post; infra failures are re-run up to twice through an injected callback and then **counted in the denominator**. Trial count is preserved.
  - **Activation:** only trials whose mechanism beacon fired are credited; an inert patch is rejected even when the raw treatment mean is higher.
  - **Significance:** per-task paired differences using `src/evaluation/stats.ts`; z ≥ 1.96; 95% bootstrap CI seeded from `runId`; minimum 5 paired tasks.
  - **Two-Gate:** L ≥ λ, D_R ≤ δ, and λ > (1−Z)δ with Z = treatment/baseline retained pass rate; records failure-task gain, retained-task drift, retention ratio and margin.
  - Every rejection carries a reason string, including which gate failed.
- `src/evaluation/sealed-gate.ts` — read-only view of the external sealed store. It exposes freeze/report metadata only, verifies hash pins, and refuses to treat an unscored freeze as evidence. `assertSelectionSafe()` stops selection if a score already exists.
- `src/evaluation/attribution.ts` — recorded-trace counterfactual ablation using Phase 1 replay from the step after the recorded predecessor. Reports outcome delta and an independent-judge rank correlation (Spearman) with top-1 agreement. Returns `available: false` when a runtime declares no replay.
- `experiments/adaptive-runtime/preregistration-v2-credit.md` — thresholds frozen before any E3 run.

## Acceptance evidence

| Requirement | Evidence |
|---|---|
| Inert patch rejected despite positive raw mean | `credit.test.ts`: treatment rate > baseline rate, activation false, reason names the beacon |
| Known-harmful patch rejected | Two tests: failure gain below λ, and retained drift above δ; both reach significance then reject with a Two-Gate reason |
| Every rejection has a reason | Table-driven test over seven rejection cases |
| Infra failures counted, not dropped | Rerun callback called exactly twice; `infraFailures = 1`, `pairedTasks = 8`, verdict reason records the count |
| Sealed access mechanical | `sealedChecked: true` in selection rejects; `mode: final` without a validated report rejects; with a valid report it proceeds. `sealed-gate.test.ts` verifies pins, unscored freezes and changed hashes |
| Counterfactual attribution | `attribution.test.ts`: ablating a successful `afterTool` step changes outcome 0.5 → 0, delta 0.5; log bytes unchanged; unavailable when replay is absent |
| Fidelity against judge | Rank correlation and top-1 agreement implemented and unit-tested on identical/partial/disjoint rankings |

Full gate suite: `verify:all`, `typecheck`, `test` (169 files / 1795 tests), `harness:test`, `runtime:test`, `size:budget`, `review:visual` — all exit 0.

## What this does NOT establish

- No E3 result exists. We have not run a candidate through the engine on real tasks, so G2 (does the credit engine reject inert and harmful patches *in a live run*?) is not yet evaluated.
- The sealed suite has not been scored: `suite.reviewedBy` is still null, so `freeze` refuses. The once-only scoring path is enforced in code and unit-tested, but not exercised end to end on the real sealed suite.
- Attribution fidelity has a scorer but no independent judge has been run on real data; no fidelity number is reported.
- Counterfactual attribution is available only on NTOX-native. DSH and Kilo declare `replay: false` and are marked unavailable, per Phase 2.

## Next

Phase 4 (harness genome and self-evolution) can be designed against the credit engine, but no promotion may occur until an E3 run passes G2. The human sealed review and the sealed determinism pilot remain the gate for any treatment run.
