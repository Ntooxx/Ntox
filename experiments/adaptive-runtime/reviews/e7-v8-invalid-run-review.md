# Senior Engineering Review — E7 v8 invalid run

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27. **Not an independent human review.**
**Scope:** run `e7-branching-v8-2026-11-27T11-50-36-527Z` — `e8-invalid-report.json`, `run-report.md`, `cost-ledger.jsonl`, `preregistration-v8-e7-rerun.md`, `run-e7-branching-v8.mjs`.

## Evidence inventory

| Item | Value |
|---|---|
| Decisions hash | `51d438149fb809b53b2e40303072e54a840209c2bd9a6f3f44b39b3091dda996` |
| Freezes | Four written before any model call; **none scored** |
| World imaginations | 64; 32 parse failures, all on `inclusionai/lingsante-3.1-air-vl` |
| Differentiation | lingsante 0/8 differentiated K=3 tasks; deepseek 5/8 |
| Cost | USD 0.00455722, fully logged |
| Result artifacts | `e8-invalid-report.json`, `run-report.md`, `cost-ledger.jsonl`; no seal-access logs because no score was requested |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| **High** | V1 failed: 32 of 64 world estimates unparseable, all lingsante. Its responses were empty content even after three attempts, so no estimate could be formed | Pre-registered gate stopped the run before scoring. Reported as invalid, not as a null result |
| **High** | V2 also failed because lingsante had no differentiated K=3 task | Same. deepseek passed V2 with 5/8 differentiated tasks and selected non-default procedures on some tasks |
| Medium | The failure is model-specific, not a harness failure: deepseek parsed 32/32 estimates and its selections varied | Recorded. Any future run must pre-register a replacement second model before treatment, not choose one after seeing this result |
| Medium | Cost was incurred without a score | Disclosed; this is the cost of a pre-registered validity gate doing its job |
| Low | Empty-content responses were retried and logged explicitly as `empty_response_retry` | Improved over v7, where such retries were not labelled as infra failures |

## Adversarial pass

Rejected readings: (1) "the invalid run is another null result" — no score was requested, so there is no result; (2) "deepseek's 5/8 differentiated tasks prove branching works" — no sealed score exists and no paired statistic was computed; (3) "swap in a model that worked and reuse this run" — the model set is part of the design and cannot be changed post hoc without a new pre-registration.

## Verdict

**APPROVE** for publishing the run as an **invalid-run finding** with its full cost ledger.

**REJECT** for any paired result, null or capability claim derived from this run. E7 remains without a valid paired result.

### Conditions for any future E7 run

1. New run ID, new pre-registration written before treatment, naming both models.
2. A pre-treatment capability check that each named model can emit the required world-model format; models that cannot are excluded before treatment, not after.
3. The same V1/V2 gates before scoring.
4. Delegated review recorded as such.
