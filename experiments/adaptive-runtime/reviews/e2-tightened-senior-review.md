# Senior Engineering Review — E2 tightened equal-compute replication

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27. **Not an independent human review.**
**Scope:** run `e2-tightened-2026-11-27T13-37-29-122Z` — `e2-report.json`, `run-report.md`, `cost-ledger.jsonl`, `preregistration-v12-e2-tightened.md`, `run-e2-tightened.mjs`.

## Evidence inventory

| Item | Value |
|---|---|
| Suite / design | `selection/suite.json`, 8 tasks × 3 attempts × 1 seed = 24 trials per arm per model |
| Tokenizer match | Cognitive prefix 41 `gpt-tokenizer` tokens; filler verified at 41 tokens before any call |
| Results | gpt-4o-mini 9/24 vs 9/24, z = 0, CI [−0.2083, 0.2083]; deepseek 17/24 vs 16/24, z = 0.5692, CI [−0.0833, 0.2083] |
| Input tokens | gpt-4o-mini 3639 vs 3639 (equal in 24/24 pairs); deepseek 3456 vs 3482 (equal in 7/24 pairs) |
| Completion tokens | gpt-4o-mini 653 vs 466; deepseek 636 vs 728 |
| Cost | USD 0.00512138, 96 calls, 0 infra failures |
| Sealed access / promotion | 0 / 0 |

## Epistemic checks

| Check | Finding |
|---|---|
| Design before run? | Yes. v12 hash precedes all calls; tokenizer match asserted before treatment |
| Paired, absolute rates, CI, cost? | Yes |
| Equal-compute control? | Input side matched at tokenizer level; provider-level input tokens do not always match exactly (deepseek), and completion tokens differ. Declared, not hidden |
| Null recorded? | Yes, both comparisons with full statistics |
| Generalisation? | Limited to two named models and one seed |
| Capability claim? | None made |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| Medium | Provider prompt-token counts drift by 1–2 tokens on deepseek despite exact tokenizer-level filler | Declared. "Exact input equality at the provider" is not claimed; per-call counts logged |
| Medium | Completion tokens differ substantially between arms; total API tokens still not equal | Declared as irreducible when the model chooses output length; sensitivity analysis is exploratory only |
| Medium | One seed and 24 trials per arm, smaller than the original 72 | Declared in v12 |
| Low | Exploratory completion-token-matched subset conditions on a post-treatment variable | Labelled exploratory and not primary |

## Adversarial pass

Rejected readings: (1) "deepseek 17/24 vs 16/24 proves learning helps" — z = 0.5692, CI includes 0, one seed; (2) "exact input matching achieved equal compute" — completion tokens differ and provider prompt tokens drift; (3) "the sensitivity analysis is the primary result" — it is exploratory and declared post-treatment. No benign-looking report smuggles a learning claim through.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing the two null paired results with their token split and cost as observations.

**REJECT** for any capability, learning, cognition or improvement claim.

### Conditions to clear

1. Publish absolute rates, paired z, 95% CI, prompt/completion token split and cost.
2. Disclose the one-seed design, provider tokenisation drift and completion-token imbalance.
3. Label the completion-token-matched analysis exploratory.
4. Label this review as delegated agent review, not independent human review.
