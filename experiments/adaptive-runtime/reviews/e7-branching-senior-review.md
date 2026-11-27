# Senior Engineering Review — E7 live predictive branching

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27. The operator selected workstream W3; that delegation covers an agent-performed review of this run. **Not an independent human review.**
**Scope:** run `e7-branching-2026-11-27T11-30-59-211Z` — `e7-report.json`, `run-report.md`, `cost-ledger.jsonl`, `seal-access/*.jsonl`, `preregistration-v7-e7-branching.md`, `run-e7-branching.mjs`.
**Out of scope:** task content and expected answers, E1–E6/E8, promotion decisions.

## Evidence inventory

| Item | Value |
|---|---|
| Code commit / artifact commit | `46d423fd…1708bb` / `e3cb5bfb…f63c44` (no `src/` change) |
| Decisions hash | pinned by four freezes written 11:30:59Z, before any model call |
| Freezes | `seal-e3407531`, `seal-3c2ea497`, `seal-e286223c`, `seal-a259d973`; one score each, 11:36:41–42Z |
| Cells | 2 models × 2 arms × 8 tasks = 16 answer tasks, 64 world imaginations |
| Results | 6/8 in every cell for both models; paired z = 0 for both |
| Cost | USD 0.00616972; 32 `world_parse_fallback`, 64 `world_retry_success`, 9 `answer_retry_success` |
| Source changes | None. Five new files |

## Epistemic checks

| Check | Finding |
|---|---|
| Design written before treatment? | Yes. v7 hash in start ledger record and all four freezes; freezes precede calls |
| One score per freeze? | Yes. Four distinct stores, one freeze and one score each |
| Paired, absolute rates, CI, cost? | Yes |
| Equal compute? | Only in harness accounting (`tokenCost` + padding); K=3 makes 48 extra world-model calls. Declared in v7 |
| Negative/null recorded? | Yes; both nulls fully reported |
| Generalisation? | None made |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| **High** | The treatment was degenerate. All 32 lingsante world estimates were unparseable and fell back to 0.5/0.5, producing a three-way tie resolved to `direct` by the declared tie-break. Deepseek's parsed estimates also chose `direct` on all 8 K=3 tasks. K=3 therefore applied the same procedure as K=1 on every task | `treatmentValidityDisclosure` added to `e7-report.json` and a paragraph to `run-report.md`. The null must be reported as a comparison of extra world-model calls, **not** as evidence about branch-based procedure selection. E7 must not be described as having established anything about branching value |
| High | 64 world-call and 9 answer-call retries followed empty model responses; `failed` flags record only exceptions | Disclosed in the same paragraph; each retry charged and logged; empty responses counted as failed attempts |
| Medium | Equal budget is accounting-level only; real API tokens and cost are higher in K=3 | Declared in v7 and reported in the ledger |
| Medium | World-model progress/risk estimates are self-reported and uncalibrated | Declared; 32 fallbacks make calibration impossible for lingsante |
| Medium | The arms differ in both branch count and potentially selected procedure (though here selection never changed it) | Declared in v7 |
| Low | Harness pass values are placeholders | Declared; sealed controller authoritative |

## Adversarial pass

Rejected readings: (1) "6/8 in every cell proves branching is neutral" — the K=3 arm never selected a different procedure, so the comparison is not a branching test; (2) "deepseek's parsed 1.0/0 estimates validate the world model" — they still selected the default procedure on every task and no independent calibration exists; (3) "equal harness budget means equal compute" — false at API level, disclosed. No benign-looking report smuggles a branching claim through.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing the null and the exact cost ledger, with the treatment-validity disclosure attached.

**REJECT** for any claim that predictive branching was tested and found neutral, or for any capability, planning, transfer or improvement claim.

### Conditions to clear

1. Attach the treatment-validity disclosure to every citation of this run.
2. Describe E7 as "run with a degenerate treatment; null, uninformative about branch selection value", not as "evaluated" or "no branching effect".
3. Disclose the API-token imbalance and retry counts.
4. Label this review as delegated agent review, not independent human review.
5. No promotion follows. A future E7 rerun needs a world-model output format that parses reliably and a pre-registered check that the K=3 arm actually selects a non-default procedure before any result is treated as a branching test.
