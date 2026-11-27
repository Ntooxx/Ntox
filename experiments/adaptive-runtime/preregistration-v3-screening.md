# Pre-registration v3 — six-model screening

**Status:** registered before the run, 2026-11-27. New run ID required; this is a screening run, not a confirmation of v1.

| Item | Value |
|---|---|
| Models | `tencent/hy4-flash`, `inclusionai/lingsante-3.1-air-vl`, `inclusionai/ling-3.1-flash`, `inclusionai/ling-3.0-flash`, `mistralai/mistral-nemo`, `nex-agi/nex-n2.6` |
| Arms | kernel-only, cognitive, no-learning-equal-compute (same as v1) |
| Tasks | public selection suite (`sel-01`…`sel-08`) only |
| Attempts per task | K=3 (unchanged) |
| Seeds | 1 seed (11) instead of 3 — **documented deviation** |
| Trials per cell | 8 × 3 × 1 = 24; 72 trials per model across 3 arms |
| Total trials | 6 × 72 = 432 |
| Primary statistic | Paired per-task difference with 95% bootstrap CI; credit threshold remains z ≥ 1.96 |
| Sealed suite | **Not scored**: freeze `seal-e9c642b1` was already scored once for the v1 run, and a new decision set requires its own reviewed freeze. No sealed task is read in this screening |
| Cost | API-reported `usage.cost` per arm |
| Rationale for reduced seeds | Screen six new models within a bounded time/cost; wider CIs are reported and no confirmatory claim is made |
| Reporting | Absolute rates, paired z, CI, cost, infra failures and null results. No generalisation beyond these six models |

This screening cannot change any threshold. A model that clears z ≥ 1.96 here would still need a fresh reviewed freeze and a single sealed score before any claim.
