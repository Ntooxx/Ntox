# Senior Engineering Review — six-model screening

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27.
**Scope:** run `e1e2-2026-11-27T10-49-10-118Z`, `selection-report.json`, `run-report.md`, `preregistration-v3-screening.md`.

## Evidence inventory

| Item | Value |
|---|---|
| Run ID | `e1e2-2026-11-27T10-49-10-118Z` |
| Models | 6 named OpenRouter model IDs |
| Trials | 432 selection trials; 24 per cell |
| Design | K=3, 1 seed, public selection suite only |
| Sealed | not invoked (`NTOX_RUN_SEALED=0`) |
| Infra failures | 1 trial in `tencent/hy4-flash::cognitive`, counted in the denominator |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| Medium | One-seed screening gives wider CIs than the confirmatory design | Reported as screening only; no confirmatory claim |
| Medium | Exact token totals differ between arms because model output length varies | Cost and tokens reported; no exact-compute claim |
| Low | The selected comparison (lingsante z=1.5275) did not clear z ≥ 1.96 | Reported as null; no promotion or promotion-adjacent action |
| Low | `ling-3.0-flash` E1 has a negative paired z with CI excluding 0 | Reported as an observed degradation on that model, not a credit |
| Low | A prior 300 s timeout killed a partial run before it wrote results | Documented; full rerun produced the single authoritative report |

## Adversarial pass

The strongest misleading reading would be "z=1.5275 is close to 1.96, so the effect is real". That was rejected: the pre-registered threshold was not changed, and no sealed confirmation was run for this screening.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing the screening as null with the one-seed caveat and the negative finding.

**REJECT** for any capability claim, for treating any of these models as a second runtime, or for reusing this screening as sealed evidence.
