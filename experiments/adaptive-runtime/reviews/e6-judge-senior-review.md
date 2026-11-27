# Senior Engineering Review — E6 model-judge fidelity

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27. **Not an independent human review.**
**Scope:** run `e6-judge-2026-11-27T13-28-50-605Z` — `e6-report.json`, `run-report.md`, `judge-ledger.jsonl`, `preregistration-v11-e6-judge.md`, `run-e6-judge.mjs`; superseded run `e6-judge-2026-11-27T13-28-28-313Z`.

## Evidence inventory

| Item | Value |
|---|---|
| Traces | 6 deterministic locally generated hash-chained event logs, verification ok |
| Ablation | `counterfactualAttribution` on 5 tool steps per trace; ranking by delta desc, step order tie-break |
| Judge | `openai/gpt-4o-mini`, temperature 0, seed 101, 6 calls, USD 0.00013770 |
| Sealed access / promotion | 0 / 0 |
| Aggregate | judge mean r = 0.9000, random = −0.2000, heuristic = 0.6667; top-1 judge 5/6, heuristic 5/6 |
| Validity | 6/6 usable traces; threshold was 4 |
| Superseded run | Exact-line parser contradicted the declared "ignore other text" rule; 1/6 parsed; not cited |

## Epistemic checks

| Check | Finding |
|---|---|
| Design before run? | Yes. v11 hash precedes all judge calls; judge prompt and parse rule fixed in the runner |
| Parse rule applied as declared? | Yes in the cited run; the first run deviated and is superseded |
| Controls present? | Yes: seeded random and order-of-appearance heuristic |
| Null recorded? | The decision is explicitly an observation, not a capability claim; no null was hidden |
| Generalisation? | Limited to six synthetic traces and one model judge |
| Independent human? | No. Recorded as model-judge under delegation |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| High | The ablation ranking is largely determined by which step failed, and the judge saw success/failure labels | Declared as a confound in the cited artifacts. Perfect/near-perfect correlation does not establish counterfactual faithfulness in a stronger sense |
| Medium | First run's parser was stricter than the declared rule | Documented as superseded with reason; not cited |
| Medium | Six synthetic traces | Declared in v11 and the report; no generalisation |
| Medium | Judge is a model, not an independent human | Declared in every artifact; no upgrade to independent status |
| Low | Top-1 agreement ties the heuristic (5/6 each) | Reported; the judge's advantage is in mean rank correlation, not top-1 |

## Adversarial pass

Rejected readings: (1) "attribution is faithful" — the judge beat controls on a synthetic task where the answer is visible in the failure pattern; (2) "independent judge validated the engine" — the judge is a model under delegation; (3) "the first invalid run is a null result" — it was a parser failure and is superseded, not a result. No benign-looking report smuggles a faithfulness claim through.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing the model-judge correlation as an observation with both controls and the confound attached.

**REJECT** for any claim that counterfactual attribution is faithful, that the judge was independent, or that any capability improved.

### Conditions to clear

1. Cite the superseded-run disclosure and the confound in every citation.
2. State that the judge is a model under delegation, not an independent human.
3. Report random and heuristic correlations alongside the judge correlation.
4. Do not generalise beyond six synthetic traces and one judge model.
