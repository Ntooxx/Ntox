# Pre-registration v2 — E3 credit thresholds

**Status:** frozen before any E3 treatment run, 2026-11-27. Do not edit after a run; a change requires a new run ID and a new freeze (E1/E12).

| Decision | Frozen value | Rationale |
|---|---|---|
| Paired significance | z ≥ 1.96, two-sided 95% CI from 2,000 bootstrap resamples seeded from `runId` | Same threshold as §7 E3 |
| Minimum paired tasks | 5 | Prevents a z statistic on 2–3 tasks from being called evidence |
| λ (minimum failure-task gain) | 0.10 absolute pass-rate difference | A credited patch must repair failures, not only preserve them |
| δ (maximum retained-task drift) | 0.05 absolute pass-rate difference | Small regressions are allowed; larger ones reject |
| Two-Gate rule | L ≥ λ, D_R ≤ δ, and λ > (1−Z)δ with Z = treatment/baseline retained pass rate | Theory paper's admission rule |
| Retention ratio Z | Clamped to [0,1]; baseline rate 0 ⇒ Z = 0 | Conservative when no retained task passed at baseline |
| Infra failures | Up to two reruns, then counted as failures in the denominator | Never silently dropped |
| Beacon | A trial is credited only if its activation beacon fired | Inert patches cannot earn credit |
| Sealed access | `mode: selection` rejects `sealedChecked: true`; `mode: final` requires a validated single-scored sealed report | Mechanical E3/E12 enforcement |
| Attribution | Recorded-trace ablation via Phase 1 replay; unavailable when a runtime declares `replay: false` | No counterfactual claim on trace-only runtimes |

Thresholds are implemented as `DEFAULT_THRESHOLDS` in `src/evaluation/credit.ts`. Any run must record the threshold object in its ledger, even when defaults are used.

This pre-registration does **not** authorise a treatment run: the human sealed-suite review (`reviewedBy`) and sealed determinism pilot remain open.
