# E1/E2 run report — e1e2-2026-11-27T10-30-44-399Z

**Commit:** 7e7d6186181e1aaea1919e300944f96606a65e02

**Models:** openai/gpt-4o-mini, deepseek/deepseek-chat

**Arms:** kernel-only (no cognitive context and no filler); cognitive (cognitive layer context injected); no-learning-equal-compute (neutral filler matched to cognitive context tokens)

**Trials:** 432 · **context tokens:** 32 · **token estimator:** whitespace-delimited tokens for filler; exact API usage for cost

## Selection results (absolute rates)

| Model | Arm | Passed / trials | Pass rate | API tokens | Cost USD | Infra failures |
|---|---|---:|---:|---:|---:|---:|
| openai/gpt-4o-mini | kernel-only | 26/72 | 0.3611 | 9170 | 0.001950 | 0 |
| openai/gpt-4o-mini | cognitive | 27/72 | 0.3750 | 12302 | 0.002469 | 0 |
| openai/gpt-4o-mini | no-learning-equal-compute | 27/72 | 0.3750 | 12690 | 0.002993 | 0 |
| deepseek/deepseek-chat | kernel-only | 50/72 | 0.6944 | 9228 | 0.003911 | 0 |
| deepseek/deepseek-chat | cognitive | 49/72 | 0.6806 | 12411 | 0.004932 | 0 |
| deepseek/deepseek-chat | no-learning-equal-compute | 45/72 | 0.6250 | 12330 | 0.005232 | 0 |

## Paired comparisons

| Comparison | Paired tasks | Paired z | 95% CI lower | 95% CI upper | Mean difference | Threshold z >= 1.96 |
|---|---:|---:|---:|---:|---:|---|
| openai/gpt-4o-mini::E1 cognitive-kernel | 8 | -1.0000 | -0.0417 | 0.0000 | -0.0139 | not cleared |
| openai/gpt-4o-mini::E2 learning-equalcompute | 8 | 0.0000 | -0.3750 | 0.3750 | 0.0000 | not cleared |
| deepseek/deepseek-chat::E1 cognitive-kernel | 8 | 0.4237 | -0.0417 | 0.0833 | 0.0139 | not cleared |
| deepseek/deepseek-chat::E2 learning-equalcompute | 8 | -1.3229 | -0.1389 | 0.0000 | -0.0556 | not cleared |

**Selection decision:** deepseek/deepseek-chat::E1 cognitive-kernel (paired z 0.4237). Sealed data was not read during selection.

## Sealed confirmation (scored once)

- Freeze ID: seal-e9c642b1
- Decisions hash: ea43c98539b4b38ac29ea49b220c03bf341497f1c4d47fb39178d879fe8f3e1a
- Suite hash: 6ff8d51c145c4ddd8c8701892725c881e9f147209e29b12ed0ed3a10ba414d01
- Model / arm: deepseek/deepseek-chat / cognitive
- Result: 6/8 tasks passed
- Score timestamp: 2026-11-27T10:33:14.769Z

## Interpretation and null-result treatment

No selection comparison cleared the pre-registered paired threshold. Both E1 and E2 are reported as null for this run; no cognitive-layer or learning claim is made.

The sealed result is a single confirmation score, not a paired comparison. E3/E4 remain unevaluated: no evolved candidate was promoted and no cross-runtime arm was run (no DSH/Kilo binaries were available).

## Cost accounting

Costs are the API-reported `usage.cost` values summed per arm. No latency claim is made. Filler tokens were matched by whitespace-token estimate; exact API token counts are reported per arm.

## Skeptical checklist

- Selection and sealed sets disjoint: yes (different IDs and inputs).
- Sealed test read during selection: no; freeze happened after the selection decision was written.
- Equal-compute no-learning arm: present; token totals reported above.
- Paired per task with CI: yes for E1/E2 selection comparisons.
- Seeds and attempts: 3 seeds, 3 attempts per task, pre-registered.
- Infra failures: counted in the denominator; no silent drops.
- Negative results: reported above when a comparison did not clear the threshold.
- Generalisation: limited to the two named models; no runtime transfer claim.
- Forbidden language: none used; no relative-percentage or capability claim.
