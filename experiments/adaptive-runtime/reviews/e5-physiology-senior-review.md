# Senior Engineering Review — E5 live physiology

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27. The operator selected workstream W3; that delegation covers an agent-performed review of this run. **Not an independent human review.**
**Scope:** run `e5-physiology-2026-11-27T11-25-06-762Z` — `e5-report.json`, `run-report.md`, `cost-ledger.jsonl`, `seal-access/*.jsonl`, `preregistration-v6-e5-physiology.md`, `run-e5-physiology.mjs`.
**Out of scope:** task content and expected answers, E1–E4/E6–E8, promotion decisions.

## Evidence inventory

| Item | Value |
|---|---|
| Code commit / artifact commit | `46d423fd…1708bb` / `e3cb5bfb…f63c44` (no `src/` change) |
| Decisions hash | `6c7f041d03d05f8e5c75733b479ef1fa37b993766cb1e39acd1ace0cbdacca2f` |
| Freezes | Six, all written 11:25:07Z before any model call; one score each, 11:30:02–03Z |
| Cells | 2 models × 3 arms × 8 tasks = 48 answer tasks |
| Results | lingsante 4/8 → 5/8 (gated and gated+sleep), z = 1.0; deepseek 6/8 → 6/8, z = 0 for both contrasts |
| Cost | USD 0.00341801; 66 `model_call` events, 18 `retry_success` events |
| Source changes | None. Five new files (pre-registration, runner, three result artifacts) |

## Epistemic checks

| Check | Finding |
|---|---|
| Design written before treatment? | Yes. v6 hash is in the start ledger record and in all six freezes; freezes precede calls |
| Selection and sealed sets disjoint? | Yes. `sel-*` vs `seal-*`; sealed read only after freezes |
| One score per freeze? | Yes. Six distinct stores, one freeze and one score each; no prior freeze re-scored |
| Equal-compute control? | Harness context tokens are fixed by budget plus filler padding; `equalCompute` is asserted by the shipped harness. Not equal at API token level — declared in v6 |
| Paired, absolute rates, CI, cost? | Yes. Task-ID pairing, bootstrap CI, full per-call ledger |
| Negative/null recorded? | Yes. Both nulls and the positive-but-below-threshold z = 1.0 are reported with full statistics |
| Generalisation? | None made |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| High | 18 empty-content responses were retried, but the runner's per-task `infraFailure` flag records only thrown exceptions (0), so the artifact originally understated infra failures | Corrected: `retryDisclosure` added to `e5-report.json` and a paragraph to `run-report.md`. Empty responses counted as failed attempts, charged and logged. Never silently dropped |
| Medium | Six freezes instead of one | Pre-registered in v6; each scored once; all pins identical. Disclose |
| Medium | Retrieved episodes are fixed synthetic text unrelated to sealed tasks | Declared in v6. The test is about conditional retrieval under a fixed budget, not memory quality |
| Medium | API output tokens differ between arms despite equal harness context tokens | Declared. Not treated as an effect |
| Medium | Uncertainty schedule (0.9/0.1 alternating by index) is an assumption | Declared. Not tuned on results |
| Low | Harness pass values are placeholders, not findings | Declared; the sealed controller is authoritative |

## Adversarial pass

Rejected readings: (1) "lingsante 5/8 vs 4/8 proves gating helps" — z = 1.0, CI [0, 0.375] includes 0, one model; (2) "deepseek ties prove no effect of physiology anywhere" — only two named models on eight tasks; (3) "the store shrinkage from consolidation explains the gain" — no comparison cleared threshold and store metrics are secondary. No benign-looking report smuggles a claim through.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing the null contrasts, absolute rates, store/consolidation metrics and exact cost ledger as observations.

**REJECT** for any capability, learning, sleep-consolidation, transfer or improvement claim.

### Conditions to clear

1. Publish only absolute rates, paired z, CI, cost and secondary metrics; no capability claim.
2. Disclose the six-freeze design and the retry correction in any citation.
3. Disclose that equal compute holds only at harness context-token level.
4. Label this review as delegated agent review, not independent human review.
5. No promotion follows; E5 status becomes "run, null" rather than "evaluated with a benefit".
