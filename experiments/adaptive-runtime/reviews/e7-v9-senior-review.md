# Senior Engineering Review — E7 v9 valid run

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27. **Not an independent human review.**
**Scope:** run `e7-branching-v9-2026-11-27T12-42-08-962Z` — `e9-report.json`, `run-report.md`, `cost-ledger.jsonl`, `seal-access/*.jsonl`, `preregistration-v9-e7-valid-models.md`, `run-e7-branching-v9.mjs`, and probe `world-format-probe-2026-11-27T12-41-10-869Z`.

## Evidence inventory

| Item | Value |
|---|---|
| Decisions hash | `02dd28674b97e29f90fca1545b8a4650540654641c3e86c36253ba2e4596c461` |
| Models | `deepseek/deepseek-chat`, `openai/gpt-4o-mini` — both passed the pre-treatment format probe |
| Probe | 6 candidate models, 3 passed; USD 0.00013059; no sealed task or treatment |
| Freezes | Four, all written 12:42:09Z before any model call; one score each, 12:43:19–20Z |
| Validity | 0/64 unparseable world estimates; 6/8 differentiated K=3 tasks per model |
| Selections | deepseek K=3: verify 2, steps 3, direct 3; gpt-4o-mini K=3: direct 5, verify 2, steps 1 |
| Results | deepseek 6/8 vs 6/8, z = 0; gpt-4o-mini 3/8 vs 2/8, z = −1.0, CI [−0.375, 0] |
| Cost | USD 0.00398932 for v9; USD 0.00013059 for the probe |

## Epistemic checks

| Check | Finding |
|---|---|
| Models chosen before treatment? | Yes. The probe completed at 12:41:10Z; v9 treatment began 12:42:08Z. Failed models were excluded before treatment, not after |
| Design written before treatment? | Yes. v9 hash in start ledger record and all four freezes; freezes precede calls |
| One score per freeze? | Yes. Four stores, one freeze and one score each; no prior freeze re-scored |
| Validity gates before scoring? | Yes. `validity_gates` event precedes every `score` event; both gates passed |
| Paired, absolute rates, CI, cost? | Yes |
| Negative/null recorded? | Yes. gpt-4o-mini's negative but non-significant contrast is reported with full statistics |
| Generalisation? | None made |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| Medium | Model selection used a format-capability probe. It prevents post-hoc model choice but the two models are not representative | Declared in v9; probe report and ledger are cited |
| Medium | Equal budget is accounting-level only; K=3 made 48 extra world-model calls | Declared in v9; real API tokens and cost in ledger |
| Medium | Arms differ in branch count and potentially selected procedure; V2 confirms differentiated scores but not selection of a non-default procedure on every task | Declared. Selection distribution published above |
| Medium | World-model estimates are self-reported and uncalibrated; one gpt-4o-mini response was prose beginning "1." and was parsed as 1/1 by the declared rule | Declared as a limitation of the parse rule; raw text logged for audit |
| Low | Harness pass values are placeholders | Declared; sealed controller authoritative |

## Adversarial pass

Rejected readings: (1) "branching is neutral" — deepseek is tied but gpt-4o-mini is negative and non-significant; the instruction is not to call this neutrality; (2) "gpt-4o-mini degradation proves branching harms" — z = −1.0 with CI including 0, n = 8, one model; (3) "the probe was a screening result" — it measured output format only, with no sealed task and no pass-rate outcome. No benign-looking report smuggles a claim through.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing the two null paired results, the selection distribution, and the exact cost ledgers as observations.

**REJECT** for any capability, planning, transfer, improvement or equivalence claim based on this run.

### Conditions to clear

1. Publish only absolute rates, paired z, 95% CI, cost and secondary metrics; no capability claim.
2. Cite the pre-treatment probe and disclose that it was a format check, not a performance screen.
3. Disclose the API-token imbalance, self-reported estimates and the parse-rule limitation.
4. Label this review as delegated agent review, not independent human review.
5. No promotion follows. E7 status becomes "run, null" for these two named models only.
