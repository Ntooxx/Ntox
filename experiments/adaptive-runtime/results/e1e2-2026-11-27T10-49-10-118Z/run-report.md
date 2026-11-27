# E1/E2 run report — e1e2-2026-11-27T10-49-10-118Z

**Commit:** 3b8fe6c850ecf6f1dc00847dc22b1b8049b801b8

**Models:** tencent/hy4-flash, inclusionai/lingsante-3.1-air-vl, inclusionai/ling-3.1-flash, inclusionai/ling-3.0-flash, mistralai/mistral-nemo, nex-agi/nex-n2.6

**Arms:** kernel-only (no cognitive context and no filler); cognitive (cognitive layer context injected); no-learning-equal-compute (neutral filler matched to cognitive context tokens)

**Trials:** 432 · **context tokens:** 32 · **token estimator:** whitespace-delimited tokens for filler; exact API usage for cost

**Design:** K=3, seeds=[11], tasks per cell=24, sealed enabled=false

This is a screening run with one seed; CIs are wider than the confirmatory design and no confirmatory claim is made.

## Selection results (absolute rates)

| Model | Arm | Passed / trials | Pass rate | API tokens | Cost USD | Infra failures |
|---|---|---:|---:|---:|---:|---:|
| tencent/hy4-flash | kernel-only | 15/24 | 0.6250 | 7023 | 0.001194 | 0 |
| tencent/hy4-flash | cognitive | 13/24 | 0.5417 | 7723 | 0.001147 | 1 |
| tencent/hy4-flash | no-learning-equal-compute | 15/24 | 0.6250 | 7635 | 0.001237 | 0 |
| inclusionai/lingsante-3.1-air-vl | kernel-only | 12/24 | 0.5000 | 8033 | 0.001013 | 0 |
| inclusionai/lingsante-3.1-air-vl | cognitive | 10/24 | 0.4167 | 9719 | 0.001153 | 0 |
| inclusionai/lingsante-3.1-air-vl | no-learning-equal-compute | 11/24 | 0.4583 | 8777 | 0.001018 | 0 |
| inclusionai/ling-3.1-flash | kernel-only | 6/24 | 0.2500 | 8568 | 0.001394 | 0 |
| inclusionai/ling-3.1-flash | cognitive | 7/24 | 0.2917 | 9835 | 0.001509 | 0 |
| inclusionai/ling-3.1-flash | no-learning-equal-compute | 10/24 | 0.4167 | 9391 | 0.001426 | 0 |
| inclusionai/ling-3.0-flash | kernel-only | 8/24 | 0.3333 | 8225 | 0.000620 | 0 |
| inclusionai/ling-3.0-flash | cognitive | 14/24 | 0.5833 | 8610 | 0.000735 | 0 |
| inclusionai/ling-3.0-flash | no-learning-equal-compute | 13/24 | 0.5417 | 8688 | 0.000657 | 0 |
| mistralai/mistral-nemo | kernel-only | 6/24 | 0.2500 | 3018 | 0.000083 | 0 |
| mistralai/mistral-nemo | cognitive | 5/24 | 0.2083 | 3961 | 0.000103 | 0 |
| mistralai/mistral-nemo | no-learning-equal-compute | 6/24 | 0.2500 | 3748 | 0.000090 | 0 |
| nex-agi/nex-n2.6 | kernel-only | 15/24 | 0.6250 | 6218 | 0.001741 | 0 |
| nex-agi/nex-n2.6 | cognitive | 15/24 | 0.6250 | 7309 | 0.001895 | 0 |
| nex-agi/nex-n2.6 | no-learning-equal-compute | 15/24 | 0.6250 | 6762 | 0.001737 | 0 |

## Paired comparisons

| Comparison | Paired tasks | Paired z | 95% CI lower | 95% CI upper | Mean difference | Threshold z >= 1.96 |
|---|---:|---:|---:|---:|---:|---|
| tencent/hy4-flash::E1 cognitive-kernel | 8 | 1.0000 | 0.0000 | 0.2500 | 0.0833 | not cleared |
| tencent/hy4-flash::E2 learning-equalcompute | 8 | 1.0000 | 0.0000 | 0.2500 | 0.0833 | not cleared |
| inclusionai/lingsante-3.1-air-vl::E1 cognitive-kernel | 8 | 1.5275 | 0.0000 | 0.1667 | 0.0833 | not cleared |
| inclusionai/lingsante-3.1-air-vl::E2 learning-equalcompute | 8 | 0.5517 | -0.0833 | 0.1667 | 0.0417 | not cleared |
| inclusionai/ling-3.1-flash::E1 cognitive-kernel | 8 | -0.4237 | -0.2500 | 0.1250 | -0.0417 | not cleared |
| inclusionai/ling-3.1-flash::E2 learning-equalcompute | 8 | 1.4256 | 0.0000 | 0.2917 | 0.1250 | not cleared |
| inclusionai/ling-3.0-flash::E1 cognitive-kernel | 8 | -1.8209 | -0.5417 | -0.0417 | -0.2500 | not cleared |
| inclusionai/ling-3.0-flash::E2 learning-equalcompute | 8 | -0.4237 | -0.2083 | 0.1250 | -0.0417 | not cleared |
| mistralai/mistral-nemo::E1 cognitive-kernel | 8 | 1.0000 | 0.0000 | 0.1250 | 0.0417 | not cleared |
| mistralai/mistral-nemo::E2 learning-equalcompute | 8 | 1.0000 | 0.0000 | 0.1250 | 0.0417 | not cleared |
| nex-agi/nex-n2.6::E1 cognitive-kernel | 8 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | not cleared |
| nex-agi/nex-n2.6::E2 learning-equalcompute | 8 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | not cleared |

**Selection decision:** inclusionai/lingsante-3.1-air-vl::E1 cognitive-kernel (paired z 1.5275). Sealed data was not read during selection.

## Sealed confirmation

Not scored in this run.

## Interpretation and null-result treatment

No selection comparison cleared the pre-registered paired threshold for a positive effect. E1 and E2 are reported as null for this run; no cognitive-layer or learning claim is made.

- inclusionai/ling-3.0-flash::E1 cognitive-kernel: paired z -1.8209, 95% CI [-0.5417, -0.0417]. The direction is negative and the CI does not include 0; this is an observed degradation on this model, not a credit.

No sealed score was requested in this screening. E3/E4 remain unevaluated: no evolved candidate was promoted and no cross-runtime arm was run (no DSH/Kilo binaries were available).

## Cost accounting

Costs are the API-reported `usage.cost` values summed per arm. No latency claim is made. Filler tokens were matched by whitespace-token estimate; exact API token counts are reported per arm.

## Skeptical checklist

- Selection and sealed sets disjoint: yes (different IDs and inputs).
- No sealed access in this screening; the scorer was not invoked.
- Equal-compute no-learning arm: present; token totals reported above.
- Paired per task with CI: yes for E1/E2 selection comparisons.
- Seeds and attempts: 1 seed(s), 3 attempts per task.
- Infra failures: counted in the denominator; no silent drops.
- Negative results: reported above when a comparison did not clear the threshold.
- Generalisation: limited to the 6 named models; no runtime transfer claim.
- Forbidden language: none used; no relative-percentage or capability claim.
