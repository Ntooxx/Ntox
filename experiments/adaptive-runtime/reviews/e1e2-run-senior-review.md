# Senior Engineering Review — E1/E2 live run and sealed confirmation

**Reviewer identity:** agent acting under the same explicit operator delegation as `sealed-suite-senior-review.md`, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27.
**Scope:** run `e1e2-2026-11-27T10-30-44-399Z`, `selection-report.json`, `trials.jsonl`, `sealed-report.json`, `run-report.md`.

## Evidence inventory

| Item | Value |
|---|---|
| Run ID | `e1e2-2026-11-27T10-30-44-399Z` |
| Commit recorded at run start | `7e7d6186181e1aaea1919e300944f96606a65e02` |
| Trials | 432 selection trials, 8 sealed tasks |
| Models | `openai/gpt-4o-mini`, `deepseek/deepseek-chat` |
| Freeze | `seal-e9c642b1`, scored once |
| Infrastructure failures | 0 |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| Medium | E1 kernel-only arm received 9,170 / 9,228 tokens versus 12,302 / 12,411 in the cognitive arm. E1 is therefore not an equal-compute contrast. | E1 must be described as an unadjusted comparison only. E2 is the control that matters; both E2 comparisons are null. No causal claim is approved. |
| Medium | E2 filler matched the injected context (32 whitespace tokens) but total API tokens differ slightly between cognitive and no-learning arms (12,302 vs 12,690; 12,411 vs 12,330). | Report as approximate compute matching, not exact. Costs are recorded. Do not claim a perfectly matched control. |
| Low | The sealed result is one score (6/8) for one selected model/arm, with no paired sealed baseline. | It is a confirmation observation only. E3/E4 remain unevaluated. |
| Low | Several tasks were unsolved by both models, so the suite has limited headroom for detecting a small effect. | Record as a limitation; do not treat a null result as proof that no effect exists. |
| Low | A scorer change (per-task answer filenames) was made before freeze and is documented in `evaluator-change-log.md`. | Acceptable: no run was in flight and no prompt, answer, gate or threshold changed. |

No Critical or High findings. No run ID or report contains a relative-percentage improvement, an unpaired significance claim, a generalisation claim, or a capability label.

## Adversarial pass

The strongest misleading reading would be "sealed 6/8 shows the cognitive arm works". That reading was rejected: the sealed run had no paired baseline, and all four selection comparisons failed the pre-registered paired threshold (best z = 0.4237). The report explicitly states the null outcome.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing the results as null / not-detected with the token-matching caveat.

**REJECT** for any claim that the cognitive layer, memory gate, sleep consolidation, harness evolution or branching improved task performance. Those experiments were not run or did not clear the threshold.

Conditions already met in the artifact: absolute rates, paired z, 95% CIs, cost, infra-failure count, negative-result section and checklist are present.
