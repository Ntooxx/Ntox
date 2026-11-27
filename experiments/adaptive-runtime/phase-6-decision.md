# Phase 6 decision record — Predictive branching, transfer, write-up

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Parent:** Phase 5 commit `c9ebbeb`
**Decision:** Branching primitive and study harness implemented; final report exists and contains no capability claims. The decisive transfer experiment is **not run**; G4 is not evaluated.

---

## Delivered

- `src/mind/predictive-branching.ts` — MPPI-style branching with small K, weighted candidate scores (`utility = progress − riskWeight × risk`), an explicit `tokenCost`, budget-driven K reduction, and a `DualBranchMemory` that keeps planner and world-model experience separate. `imagine()` only produces an estimate; no action is executed by the planner.
- `src/evaluation/predictive-branching.ts` — E7 study harness comparing K=1 with K branches under an equal token budget (padding on the K=1 arm), with paired differences, 95% bootstrap CI and explicit memory counts.
- `experiments/adaptive-runtime/final-report.md` — experiment register E0–E8, decision gates G0–G4, cost accounting, claims audit, §1.3 checklist and open items. No claim violates §1.2.

## Acceptance evidence

| Requirement | Evidence |
|---|---|
| Final report exists | `experiments/adaptive-runtime/final-report.md` |
| Every claim has an identity and checklist | §5 claims audit with commit/run identity; §6 checklist applied to the programme |
| No forbidden language | §8 compliance statement; all E1–E8 entries are "not run" or "unit-level only" |

Unit tests cover weighted selection, budget reduction, dual-memory separation, equal-token accounting and the K=1/K=3 study shape. Full gate suite: `verify:all`, `typecheck`, `test` (173 files / 1808 tests), `harness:test`, `runtime:test`, `size:budget`, `review:visual` — all exit 0.

## Not established

- No cross-runtime transfer result: no DSH/Kilo CLI binaries were available, and the sealed suite cannot be frozen without human review. E4 is unrun and the report says so.
- No branching gain: the study harness was exercised with synthetic world models only. E7 is unrun.
- No paired CI, token delta or latency delta for any treatment arm.

## Programme status

All seven phases are implemented at the engineering level. The research question remains open. The binding blockers are unchanged: human sealed review and pilot, then live models and runtimes. Nothing in this phase changes a threshold or promotes a harness patch.
