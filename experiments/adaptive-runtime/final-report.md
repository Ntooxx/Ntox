# Adaptive Runtime — final report

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Baseline:** `dcf1cfefdf6add291f5aefe4f5c3c2eb8e21b29e` (tag `baseline-v0`)
**Live runs:** `e1e2-2026-11-27T10-30-44-399Z` (confirmatory design), `e1e2-2026-11-27T10-49-10-118Z` (six-model screening), `paired-sealed-2026-11-27T11-18-23-675Z` (paired sealed baseline), `e5-physiology-2026-11-27T11-25-06-762Z`, `e7-branching-2026-11-27T11-30-59-211Z` (degenerate), `e7-branching-v8-2026-11-27T11-50-36-527Z` (invalid, unscored), `e7-branching-v9-2026-11-27T12-42-08-962Z` (valid), `world-format-probe-2026-11-27T12-41-10-869Z` (pre-treatment capability check), `e3-gate-mechanics-2026-11-27T13-16-01-296Z`, `e6-judge-2026-11-27T13-28-50-605Z`, `e2-tightened-2026-11-27T13-37-29-122Z`, `g1-grid-v14-2026-11-27T14-13-24-482Z` (valid 2×2 grid); invalid/unscored G1 attempts `g1-grid-2026-11-27T14-05-00-569Z` and `g1-grid-2026-11-27T14-06-43-553Z` are disclosed in §1 and not cited
**Status:** Engineering phases 0–6 are implemented. E1, E2 (including a tightened-control replication), E5 and E7 have live paired null results. A live 2×2 model × runtime grid (G1) was subsequently executed on native + real DSH 0.2.2-rc.5; both paired runtime comparisons are null at |z| ≥ 1.96. Gate mechanics were exercised with a neutral candidate: G2 rejection was verified on real trial data, G3/G4 signing and rollback mechanics only synthetically. E6 has a model-judge fidelity observation with controls, not an independent-human evaluation. E3 as a gain, E4 (sealed cross-runtime transfer) and E8 as real results remain unevaluated. No capability claim is made.

This document is bound by §1 of `road-to-adaptive-runtime.md`. No relative-percentage improvement, unpaired significance claim, generalisation, capability label or "state of the art" claim appears below.

---

## 1. What was run

| Item | Identity | Evidence | Result |
|---|---|---|---|
| Baseline tooling | commit `dcf1cfe`, `baseline/manifest.json` | five baseline commands | all exit 0; 162 files / 1760 tests |
| Post-engineering tooling | final gate run | same commands plus `runtime:test`, `review:visual` | all exit 0; 173 files / 1808 tests |
| Gate rerun after v5 | commit `46d423f` plus two new artifacts | `verify:all`, `typecheck`, `test`, `harness:test`, `size:budget`, `runtime:test`, `review:visual` | all seven exit 0; 173 test files / 1808 tests; 265 non-test files within budget; frozen frontend screenshots unchanged |
| Runtime availability check | `runtime-availability-check.md` | PATH check, npm metadata, temp CLI install, real-DSH conformance attempt with local stub, then post-fix conformance | DSH v4 message-format blocker resolved (producer-owned `ntox-cognition` kind + declared `engines.dsh` range); Kilo protocol mismatch unchanged; initial proof no API spend |
| G1 live 2×2 grid (v14) | `g1-grid-v14-2026-11-27T14-13-24-482Z`, `run-report.md` | v14 pre-registration before any call; native + real DSH CLI 0.2.2-rc.5, 2 models, 8 public tasks per cell, 0 infra failures | Both paired runtime comparisons null (native − dsh z = −0.5517 and −1.5275; CIs include 0); no sealed access; no capability claim; two invalid earlier attempts disclosed |
| Gate rerun after W6 | commit `1d43d1a` plus availability artifact | same seven commands | six exit 0; `review:visual` timed out once in `glyphs/review.cjs` (30 s waitForFunction) and passed on immediate rerun. No frontend source changed; recorded as a flaky gate, not a regression |
| Visual regression | `baseline/visual-regression.jsonl`, `desktop/baselines/*` | four no-change reruns | zero material pixel differences |
| E1/E2 selection run | `e1e2-2026-11-27T10-30-44-399Z`, `results/<run>/selection-report.json`, `trials.jsonl` | 432 live trials, 2 models, 3 arms, 8 tasks, K=3, 3 seeds | no comparison cleared paired z ≥ 1.96 |
| Sealed confirmation | freeze `seal-e9c642b1`, `results/<run>/sealed-report.json` | one score after decisions frozen | 6/8 tasks passed for the selected model/arm |
| Six-model screening | `e1e2-2026-11-27T10-49-10-118Z`, `results/<run>/selection-report.json` | 432 trials, 6 models, 1 seed (documented deviation) | no comparison cleared z ≥ 1.96 |
| Lingsante sealed confirmation | `sealed-lingsante-2026-11-27T11-01-26-278Z`, `results/<run>/confirmation-report.json` | fresh freeze `seal-628f045b`, one score, 8 API calls | 3/8 tasks passed; USD 0.00041922 |
| Paired sealed baseline | `paired-sealed-2026-11-27T11-18-23-675Z`, `results/<run>/paired-sealed-report.json` | v5 pre-registration, 4 fresh freezes before any call, one score each, 32 API calls | both paired comparisons null; USD 0.00185266; 0 infra failures |
| E5 live physiology | `e5-physiology-2026-11-27T11-25-06-762Z`, `results/<run>/e5-report.json` | v6 pre-registration, 6 freezes before any call, one score each, 48 answer tasks | all four contrasts null; USD 0.00341801; retry correction disclosed |
| E7 live branching | `e7-branching-2026-11-27T11-30-59-211Z`, `results/<run>/e7-report.json` | v7 pre-registration, 4 freezes before any call, one score each, 64 world imaginations | both contrasts null but treatment degenerate; USD 0.00616972 |
| E7 v8 rerun | `e7-branching-v8-2026-11-27T11-50-36-527Z`, `results/<run>/e8-invalid-report.json` | v8 pre-registration with V1/V2 gates; 4 freezes before calls; **no score requested** | invalid: 32/64 world estimates unparseable (all lingsante); USD 0.00455722 |
| E7 v9 valid run | `e7-branching-v9-2026-11-27T12-42-08-962Z`, `results/<run>/e9-report.json` | pre-treatment format probe, v9 pre-registration, V1/V2 passed before scoring | both contrasts null; USD 0.00398932 |
| E3/E8 gate mechanics | `e3-gate-mechanics-2026-11-27T13-16-01-296Z`, `results/<run>/gate-mechanics-report.json` | v10 pre-registration; 4 real-data rejection cases; synthetic signing/rollback track | G2 rejection verified; G3/G4 machinery exercised synthetically; 0 API calls; no promotion |
| E6 model judge | `e6-judge-2026-11-27T13-28-50-605Z`, `results/<run>/e6-report.json` | v11 pre-registration; 6 synthetic traces; 6 judge calls; random + heuristic controls | judge mean r 0.9000 vs random −0.2000 and heuristic 0.6667; observation only |
| E2 tightened replication | `e2-tightened-2026-11-27T13-37-29-122Z`, `results/<run>/e2-report.json` | v12 pre-registration; exact tokenizer-level filler; 24 trials per arm per model | both comparisons null; USD 0.00512138; prompt/completion token split reported |
| Result reviews | `reviews/e1e2-run-senior-review.md`, `reviews/six-model-screening-review.md`, `reviews/lingsante-sealed-review.md`, `reviews/paired-sealed-senior-review.md`, `reviews/e5-physiology-senior-review.md`, `reviews/e7-branching-senior-review.md`, `reviews/e7-v8-invalid-run-review.md`, `reviews/e7-v9-senior-review.md`, `reviews/e3-gate-mechanics-senior-review.md`, `reviews/e6-judge-senior-review.md`, `reviews/e2-tightened-senior-review.md` | senior-engineering review skill, operator-delegated | approve null/observation/invalidity/mechanics reporting with conditions; reject any capability claim |

No real candidate was promoted. A cross-runtime arm **was** run: the DSH v4 message-format incompatibility was resolved and a live 2×2 native + DSH grid was completed with null paired results. Kilo remains blocked by a protocol with no real implementation (`runtime-availability-check.md`). Gate promotion and rollback mechanics were exercised only with a clearly synthetic candidate.

---

## 2. Experiment register (§7) — status

| ID | Status | Result |
|---|---|---|
| E0 | Observed, pass | Baseline and post-engineering commands exit 0 |
| E1 | **Run** | Null at the pre-registered threshold. Corrected paired z: gpt-4o-mini +1.0, deepseek-chat −0.4237 (cognitive − kernel-only). Both CIs include 0. Paired sealed comparison also null (below) |
| E2 | **Run** | Null. Corrected paired z: gpt-4o-mini 0, deepseek-chat +1.3229 (learning − equal-compute); tightened-control replication also null (z = 0 and 0.5692). All CIs include 0 |
| E3 | **Mechanics only** | No real candidate with a measured effect. G2 rejection verified on real trials; G3/G4 signing and rollback verified synthetically; no promotion |
| E4 | **Grid run; sealed transfer unrun** | Native + real DSH now form a working 2-runtime grid with null paired results (`g1-grid-v14-…`). No candidate has a measured gain and no sealed test was accessed, so no transfer claim; Kilo remains excluded by its private protocol |
| E5 | **Run** | Null. lingsante 4/8 → 5/8 for both treatment contrasts (z = 1.0, CI [0, 0.375]); deepseek 6/8 → 6/8 (z = 0) |
| E6 | **Run with model judge** | Judge mean rank r = 0.9000 vs random −0.2000 and heuristic 0.6667 on 6 synthetic traces; not an independent-human evaluation, no faithfulness claim |
| E7 | **Run** | v7 degenerate, v8 invalid/unscored. v9 valid: deepseek 6/8 vs 6/8 (z = 0); gpt-4o-mini 3/8 vs 2/8 (z = −1.0, CI [−0.375, 0]). null, no capability claim |
| E8 | **Mechanics only** | Unit tests plus synthetic gate-mechanics run: signed candidates and byte-identical rollback verified; no real promotion |

### Absolute selection results (72 trials per cell)

| Model | Arm | Passed / trials | Pass rate | API tokens | Cost USD |
|---|---|---:|---:|---:|---:|
| gpt-4o-mini | kernel-only | 26/72 | 0.3611 | 9,170 | 0.001950 |
| gpt-4o-mini | cognitive | 27/72 | 0.3750 | 12,302 | 0.002469 |
| gpt-4o-mini | equal-compute no-learning | 27/72 | 0.3750 | 12,690 | 0.002993 |
| deepseek-chat | kernel-only | 50/72 | 0.6944 | 9,228 | 0.003911 |
| deepseek-chat | cognitive | 49/72 | 0.6806 | 12,411 | 0.004932 |
| deepseek-chat | equal-compute no-learning | 45/72 | 0.6250 | 12,330 | 0.005232 |

Infrastructure failures: 0 in all cells.

### Paired comparisons

| Comparison | Paired tasks | Mean difference | Paired z | 95% CI | Threshold |
|---|---:|---:|---:|---|---|
| gpt-4o-mini E1 cognitive − kernel | 8 | +0.0139 | +1.0000 | [0, 0.0417] | not cleared |
| deepseek-chat E1 cognitive − kernel | 8 | −0.0139 | −0.4237 | [−0.0833, 0.0417] | not cleared |
| gpt-4o-mini E2 learning − equal-compute | 8 | 0 | 0 | [−0.375, 0.375] | not cleared |
| deepseek-chat E2 learning − equal-compute | 8 | +0.0556 | +1.3229 | [0, 0.1389] | not cleared |

All four CIs include 0. No direction is consistent across the two models for E1, and E2 is null or positive on both. These are selection-set observations on two named models; they are not generalised. **Sign-convention correction:** `pairedDifferences(baseline, treatment)` returns `treatment − baseline`; the E1/E2 harness originally passed the arms in the opposite order while labelling the comparison "first − second", so the signs above are the negations of the values stored in `selection-report.json`. Magnitudes, trial counts and the null verdicts are unchanged; see §9.

### Sealed confirmation

Scored once after the decision file was frozen: freeze `seal-e9c642b1`, 6/8 tasks passed, model `deepseek/deepseek-chat`, arm `cognitive`, timestamp `2026-11-27T10:33:14.769Z`. At the time it had no paired sealed baseline, so it did not by itself support a capability claim. The paired baseline was added by v5 below.

### Paired sealed baseline (v5)

Run `paired-sealed-2026-11-27T11-18-23-675Z`, pre-registered in `preregistration-v5-paired-sealed.md` (decisions hash `5b5f8aa9969ddf45af06e67f9f5b9397880439fc7b3198e803e2f73276d63c24`). Because the scorer permits one score per freeze, each model × arm cell used a distinct fresh store and freeze; all four freezes were written before any model call and all pin the same decisions, suite and verifier hashes. Each freeze was scored exactly once. This is disclosed as a design feature, not a re-score of an earlier freeze.

| Model | Kernel-only | Cognitive | Paired tasks | Mean difference | Paired z | 95% CI | Threshold |
|---|---:|---:|---:|---:|---:|---|---|
| inclusionai/lingsante-3.1-air-vl | 4/8 | 3/8 | 8 | −0.1250 | −1.0000 | [−0.3750, 0] | not cleared |
| deepseek/deepseek-chat | 6/8 | 6/8 | 8 | 0 | 0 | [0, 0] | not cleared |

0 infrastructure failures; USD 0.00185266 across 32 calls. The lingsante cognitive count reproduces v4's 3/8 (same tasks `seal-02`, `seal-03`, `seal-08`) under a fresh freeze; this is an observation, **not** the sealed README's "same answers scored twice" determinism pilot, which remains open. Neither comparison clears z ≥ 1.96, both CIs include 0, and the two models do not show a consistent direction. No E1 capability claim follows.

### E5 — memory physiology (v6)

Run `e5-physiology-2026-11-27T11-25-06-762Z`, pre-registered in `preregistration-v6-e5-physiology.md`. Six freezes were written before any model call; one score each. The shipped `runPhysiologyArms` harness was used with a live model runner and a fixed three-episode store; the sealed controller is the only authority on pass/fail.

| Model | always-retrieve | gated | gated+sleep | gated − always z | sleep − always z |
|---|---:|---:|---:|---:|---:|
| lingsante-3.1-air-vl | 4/8 | 5/8 | 5/8 | +1.0000, CI [0, 0.375] | +1.0000, CI [0, 0.375] |
| deepseek-chat | 6/8 | 6/8 | 6/8 | 0, CI [0, 0] | 0, CI [0, 0] |

No contrast clears z ≥ 1.96; both lingsante CIs include 0. USD 0.00341801. The harness reported equal context-token compute by fixed budget plus filler padding, but API output tokens differ; that is a declared limitation, not an effect. Eighteen empty-content responses were retried and charged; the runner's per-task infra flag captured only thrown exceptions, so `e5-report.json` and `run-report.md` carry an explicit retry correction. The retrieved episodes are fixed synthetic text unrelated to the sealed tasks, so this does not measure memory quality.

### E7 — predictive branching (v7)

Run `e7-branching-2026-11-27T11-30-59-211Z`, pre-registered in `preregistration-v7-e7-branching.md`. Four freezes were written before any model call; one score each. The shipped `runPredictiveBranchingStudy` harness was used with a live world model and answer runner.

| Model | K=1 | K=3 | Paired z | 95% CI |
|---|---:|---:|---:|---|
| lingsante-3.1-air-vl | 6/8 | 6/8 | 0 | [0, 0] |
| deepseek-chat | 6/8 | 6/8 | 0 | [0, 0] |

USD 0.00616972 across 64 world imaginations and 16 answer tasks. **The treatment was degenerate:** all 32 lingsante world-model estimates were unparseable and fell back to 0.5/0.5, so the three candidates tied and `planBranching` chose `direct` by its declared tie-break; deepseek's parsed estimates also chose `direct` on all 8 K=3 tasks. K=3 therefore applied the same procedure as K=1 on every task. The null compares extra world-model calls, **not** branch-based procedure selection. E7 is reported as "run with a degenerate treatment", not as a test that found branching neutral. Equal budget held only in harness accounting; K=3 made 48 extra API calls. Sixty-four world-call and nine answer-call retries followed empty responses and were charged.

**V8 rerun (invalid, unscored).** Run `e7-branching-v8-2026-11-27T11-50-36-527Z`, pre-registered in `preregistration-v8-e7-rerun.md`, tightened the world-model output to `progress,risk` and added two gates checked before scoring. All four freezes were written before calls. V1 failed: 32 of 64 world estimates were unparseable, all on lingsante, whose responses were empty even after three attempts. V2 also failed for lingsante (0/8 differentiated tasks); deepseek passed V2 (5/8) and selected non-default procedures on some tasks. **No sealed score was requested**, so there is no paired result from this run. USD 0.00455722 was spent and fully logged.

**V9 valid run.** A pre-treatment format probe (`world-format-probe-2026-11-27T12-41-10-869Z`, USD 0.00013059) tested six models with a generic, non-sealed prompt; `deepseek-chat`, `gpt-4o-mini` and `mistral-nemo` passed. Run `e7-branching-v9-2026-11-27T12-42-08-962Z` pre-registered the first two **before treatment** in `preregistration-v9-e7-valid-models.md`. Four freezes were written before calls. Both validity gates passed: 0/64 unparseable estimates, and 6/8 differentiated K=3 tasks per model. K=3 selected `verify`/`steps` on 5 of 8 deepseek tasks and on 3 of 8 gpt-4o-mini tasks, so the treatment was not a tie-break artifact.

| Model | K=1 | K=3 | Paired z | 95% CI | Threshold |
|---|---:|---:|---:|---|---|
| deepseek-chat | 6/8 | 6/8 | 0 | [0, 0] | not cleared |
| gpt-4o-mini | 3/8 | 2/8 | −1.0000 | [−0.375, 0] | not cleared |

USD 0.00398932; 0 infra failures. Both CIs include 0 and the directions are not consistent. These are paired observations on two named models, not a branching, planning or neutrality claim. Equal budget held only in harness accounting; K=3 made 48 extra world-model calls. World-model progress/risk estimates are self-reported and uncalibrated; one gpt-4o-mini response was prose beginning "1." and was parsed as 1/1 by the declared rule, with raw text logged for audit.

### E6 — attribution fidelity with a model judge (v11)

Run `e6-judge-2026-11-27T13-28-50-605Z`, pre-registered in `preregistration-v11-e6-judge.md`. Six deterministic, locally generated hash-chained traces were scored by `counterfactualAttribution` on each of five tool steps; the resulting delta ranking was compared with rankings from a second model, a seeded random control and an order-of-appearance heuristic. The judge saw step names, success/failure and final outcome — never the deltas. It was `openai/gpt-4o-mini` at temperature 0, seed 101, six calls, USD 0.00013770. No sealed access.

| Ranking | Mean Spearman r over 6 traces | Top-1 agreement |
|---|---:|---:|
| Model judge | 0.9000 | 5/6 |
| Random (seed 1337) | −0.2000 | 0/6 |
| Heuristic (order of appearance) | 0.6667 | 5/6 |

6/6 traces were usable (threshold 4). The judge exceeded both controls on mean rank correlation but **tied** the heuristic on top-1 agreement. This is a model-judge observation on six synthetic traces, **not** an attribution-faithfulness result and **not** an independent-human evaluation. The ablation ranking is largely determined by which step failed, and the judge saw the success/failure labels, so the high correlation may reflect that visible pattern rather than counterfactual faithfulness in a stronger sense. A first run (`e6-judge-2026-11-27T13-28-28-313Z`) used a parser stricter than the pre-registered "ignore other text" rule and parsed only 1/6 responses; it is superseded and not cited as evidence.

### E2 tightened equal-compute replication (v12)

Run `e2-tightened-2026-11-27T13-37-29-122Z`, pre-registered in `preregistration-v12-e2-tightened.md`. The neutral filler was built from exactly 41 single-token `neutral` words to match the 41-token cognitive prefix under `gpt-tokenizer`, verified before any call. Selection suite, 2 models × 2 arms × 24 trials; no sealed access.

| Model | learning | no-learning-equal-compute | Paired z | 95% CI | Prompt tokens | Completion tokens | Prompt-equal pairs |
|---|---:|---:|---:|---|---:|---:|---:|
| gpt-4o-mini | 9/24 | 9/24 | 0 | [−0.2083, 0.2083] | 3639 vs 3639 | 653 vs 466 | 24/24 |
| deepseek-chat | 17/24 | 16/24 | +0.5692 | [−0.0833, 0.2083] | 3456 vs 3482 | 636 vs 728 | 7/24 |

USD 0.00512138; 0 infra failures. Both null at z ≥ 1.96. Input tokens now match exactly at tokenizer level, but provider-reported prompt tokens drift by 1–2 tokens on deepseek (equal in only 7/24 pairs), and completion tokens differ substantially, so total API tokens are still not equal. That limitation is reported, not hidden; a completion-token-matched sensitivity analysis is exploratory only. One seed and 24 trials per arm are smaller than the original 72.

---

## Six-model screening (one seed, 24 trials per cell)

| Model | kernel-only | cognitive | equal-compute no-learning | E1 paired z | E2 paired z |
|---|---:|---:|---:|---:|---:|
| tencent/hy4-flash | 15/24 | 13/24 | 15/24 | −1.0000 | −1.0000 |
| inclusionai/lingsante-3.1-air-vl | 12/24 | 10/24 | 11/24 | −1.5275 | −0.5517 |
| inclusionai/ling-3.1-flash | 6/24 | 7/24 | 10/24 | +0.4237 | −1.4256 |
| inclusionai/ling-3.0-flash | 8/24 | 14/24 | 13/24 | +1.8209 | +0.4237 |
| mistralai/mistral-nemo | 6/24 | 5/24 | 6/24 | −1.0000 | −1.0000 |
| nex-agi/nex-n2.6 | 15/24 | 15/24 | 15/24 | 0 | 0 |

After the sign-convention correction, the largest positive paired z was +1.8209 (`ling-3.0-flash` E1), still below the pre-registered 1.96; its 95% CI is [0.0417, 0.5417], an observed improvement on that one model, not a replicated property. `lingsante` E1 was −1.5275. One infrastructure failure occurred in `tencent/hy4-flash::cognitive` and was counted in the denominator. No sealed score was requested in this screening. Full report: `results/e1e2-2026-11-27T10-49-10-118Z/run-report.md`.

---

## Lingsante sealed confirmation (fresh freeze)

Run `sealed-lingsante-2026-11-27T11-01-26-278Z`, freeze `seal-628f045b`, model `inclusionai/lingsante-3.1-air-vl`, cognitive arm. Result: **3/8 tasks passed** (`seal-02`, `seal-03`, `seal-08`). Per-call cost was logged to `results/<run>/cost-ledger.jsonl`; total API cost **USD 0.00041922** across 8 calls (329–444 tokens each).

This was a single sealed score when written, and the model was selected on a screening result reported under the earlier inverted convention as z = +1.5275 (corrected convention: lingsante E1 z = −1.5275); it did not clear the threshold under either convention. The paired baseline added by v5 found 4/8 for kernel-only versus 3/8 for cognitive (z = −1.0), so it remains an observation only. No capability, transfer or improvement claim follows from it.

---

## 3. Decision gates

| Gate | Criterion | Outcome |
|---|---|---|
| G0 | Measurement integrity | Pass for tooling and for the executed run |
| G1 | Live 2×2 grid across ≥2 runtimes | **Mechanics satisfied.** Two live models × two runtimes (native + real DSH 0.2.2-rc.5) were executed with paired per-task statistics, absolute rates, CIs, cost disclosure and a null-result section. Both comparisons null; no transfer claim. Kilo remains excluded by its protocol mismatch |
| G2 | Credit engine rejects inert/harmful patches | **Mechanically evaluated on real trial data:** 4/4 cases rejected at activation; no beacon fired, so raw differences were not credited. Significance/Two-Gate rejection still untested without a fabricated beacon |
| G3 | Candidate cleared Two-Gate and sealed test | **Machinery only:** synthetic track produced a signed candidate with byte-identical rollback; no real candidate cleared and no promotion occurred |
| G4 | Replication across two models and two runtimes | Not evaluated; there is no gain to replicate. A second runtime now exists and a live 2×2 grid was run, but replication of an effect requires an effect first |

---

## 4. Cost accounting

| Resource | Measured |
|---|---|
| API tokens | 9,170–12,690 per 72-trial cell; exact per-arm totals above |
| API cost | USD 0.00195–0.005232 per cell; the original total ≈ USD 0.0234 predates the screening and sealed runs |
| Sealed confirmation cost | USD 0.00041922 (v4, 8 calls) |
| Paired sealed baseline cost | USD 0.00185266 (v5, 32 calls), with prompt/completion token split per call |
| E5 cost | USD 0.00341801 (v6, 66 model-call events for 48 answer tasks; 18 retries) |
| E7 cost | USD 0.00616972 (v7, 64 world imaginations + 16 answer tasks; 73 retries) |
| E7 v8 invalid-run cost | USD 0.00455722 (no sealed score requested; full call ledger retained) |
| World-format probe cost | USD 0.00013059 (6 generic calls, no sealed task) |
| E7 v9 valid-run cost | USD 0.00398932 (64 world imaginations + 16 answer tasks; 0 empty-response retries) |
| E6 judge cost | USD 0.00014070 (superseded parser run) + USD 0.00013770 (cited run) |
| E2 tightened replication cost | USD 0.00512138 (96 calls, prompt/completion split per call) |
| G1 v14 grid | native arm: 16 calls, 2,880 tokens, USD 0.0008925949; DSH-side tokens/cost are not exposed by the headless CLI, so no DSH cost and no aggregate grid total is claimed |
| Tracked spend | ≈ USD 0.0407 before v5; ≈ USD 0.0663 including v5–v12, plus ≈ USD 0.0009 measured native-arm spend for the v14 grid. DSH-side spend is not exposed and is not included in the measured total |
| Wall time | recorded in `results/<run>/run-e1e2-full.log`, `results/<run>/run-six-models.log` and `results/paired-sealed-run.log` |
| Latency | not analysed as an outcome |
| Memory store size / retry loops | not part of E1/E2; E5 not run |

The original E1/E2 filler matched the cognitive context by a 32-whitespace-token estimate; v12 replaced this with an exact 41-token `gpt-tokenizer` match. In both cases total API tokens differ between arms because model output length varies. This is a reported limitation, not a claim of exact compute matching. In v5 the imbalance was larger on one call (deepseek cognitive `seal-01` reached the 256-token completion cap versus 65 tokens in the kernel arm); it is recorded in the per-call ledger and not treated as an effect.

---

## 5. Claims audit

| Claim | Identity | Checklist |
|---|---|---|
| Baseline and engineering commands exit 0 | commits `dcf1cfe` → `70b8b6d`, manifests | logs and hashes; no silent drops |
| Visual gate stable across no-change reruns | `baseline/visual-regression.jsonl` | four reruns; tolerance declared |
| No paired effect detected in E1/E2 | run `e1e2-2026-11-27T10-30-44-399Z` | paired z, CIs, absolute rates, cost, 0 infra failures, null-result section |
| Sealed confirmation 6/8 | freeze `seal-e9c642b1` | scored once; decisions hash pinned; single score not treated as paired |
| Result review approved null reporting with conditions | `reviews/e1e2-run-senior-review.md` | delegation recorded; token-matching caveat explicit |
| Paired sealed comparisons are null | run `paired-sealed-2026-11-27T11-18-23-675Z`, v5 pre-registration, four access logs | 4 freezes before calls; one score each; absolute rates, paired z, CI, 32-call cost ledger |
| Paired sealed review approved observation reporting with conditions | `reviews/paired-sealed-senior-review.md` | delegated agent review, not independent human; four-freeze design and token imbalance disclosed |
| E5 contrasts are null | run `e5-physiology-2026-11-27T11-25-06-762Z`, v6 pre-registration | 6 freezes before calls; one score each; retry correction disclosed; harness compute only context-matched |
| E7 contrasts are null but treatment degenerate | run `e7-branching-2026-11-27T11-30-59-211Z`, v7 pre-registration | K=3 chose `direct` on all 16 tasks; no branch-selection claim; parse fallbacks and retries disclosed |
| E7 v8 rerun is invalid and unscored | run `e7-branching-v8-2026-11-27T11-50-36-527Z`, v8 pre-registration | V1/V2 gates evaluated before scoring; 32/64 unparseable; no sealed score; no result |
| E7 v9 null with valid treatment | run `e7-branching-v9-2026-11-27T12-42-08-962Z`, v9 pre-registration and format probe | 0/64 parse failures; 6/8 differentiated tasks per model; non-default procedures selected; null result with CI |
| Inert candidate rejected on real trials | run `e3-gate-mechanics-2026-11-27T13-16-01-296Z`, v10 pre-registration | 4/4 activation rejections; 0 API calls, 0 sealed access, 0 git operations; superseded first run disclosed |
| Synthetic signing/rollback mechanics verified | same run, Track B | synthetic sealed-like object labelled; signatures valid; 2 byte-identical rollbacks; no real promotion |
| E6 judge exceeds controls on synthetic traces | run `e6-judge-2026-11-27T13-28-50-605Z`, v11 pre-registration | 6/6 usable; judge r 0.9000 vs random −0.2000, heuristic 0.6667; superseded parser run and failure-pattern confound disclosed |
| Tightened E2 control is null | run `e2-tightened-2026-11-27T13-37-29-122Z`, v12 pre-registration | 41-token filler verified before calls; both null; provider tokenisation drift and completion imbalance disclosed |
| E5/E7 reviews approved observation reporting with conditions | `reviews/e5-physiology-senior-review.md`, `reviews/e7-branching-senior-review.md` | delegated agent reviews; E7 explicitly rejected as evidence about branching value |
| Live 2×2 model × runtime grid is null | run `g1-grid-v14-2026-11-27T14-13-24-482Z`, v14 pre-registration | 2 models × 2 runtimes (native + real DSH), 32 trials, 0 infra failures, paired z and CIs with 0 inside both, native cost ledger, null-result section, two invalid earlier attempts disclosed, sealed suite untouched |

**No capability claim is made** for cognition, memory, harness evolution, branching or cross-runtime transfer.

---

## 6. Skeptical checklist (§1.3)

| Check | Answer |
|---|---|
| Was the sealed test touched during selection? | No; v5 freezes were written before any v5 model call, and earlier freezes after their selection decisions |
| Equal-compute no-learning control? | Present for E2; token totals approximate, not exact; result null |
| Paired comparison and CI? | Yes for E1/E2 selection, v5 sealed baseline, v6 E5 and v7 E7; all CIs include 0 |
| Seeds / attempts? | 3 seeds, 3 attempts per task in E1/E2; K=1 in sealed runs. Empty-response retries in v6/v7 are disclosed in their ledgers |
| Activation beacon on credited trials? | No credited trials in any run; gate exists in code |
| Verifier artifact explanation? | No gain reported; two tasks failed in both arms in the original E1/E2 run |
| Ablations? | E5 and E7 run with null results (E7 valid only in v9); E3 and E8 remain unit-level only |
| Second model / runtime? | Two models and two runtimes tested in a live 2×2 grid (native + DSH 0.2.2-rc.5); both paired runtime comparisons null; Kilo still excluded |
| Cost in tokens/latency/memory? | Tokens and USD reported for every run; latency not analysed; store size/retry loops recorded in E5 |
| Negative result written down? | Yes: every pre-registered comparison to date failed the threshold |
| Invariant violations in evolution? | 0 in the synthetic mechanics run; real active genome untouched; no live promotion |

---

## 7. Open items

1. E3 still needs a real candidate with a measured effect: G2 is now mechanically evaluated (inert candidate rejected on real trials) and G3/G4 signing/rollback machinery is verified synthetically, but no real candidate has cleared Two-Gate or been promoted. E6 has a model-judge observation, not an independent-human evaluation; a faithfulness claim still needs an independent judge and non-synthetic traces with non-visible ablation cues. E7 now has a valid null on two named models, but no capability or neutrality claim follows.
2. E4 still needs a **candidate with a measured gain and a sealed test**. A working second runtime now exists: the DSH v4 format blocker was resolved and a live 2×2 grid was run on native + DSH with null paired results. Kilo remains excluded by its private protocol. No transfer claim is possible until a real candidate clears Two-Gate and is scored once on a sealed suite across both runtimes.
3. **Partially addressed by v12:** the filler now matches the cognitive prefix exactly at tokenizer level, and prompt/completion tokens are logged separately. Provider prompt-token counts still drift by 1–2 tokens on one model, and completion-token length remains model-determined, so exact total-token equality is not achievable without controlling model output. This is reported as a limitation.
4. **Closed by v5:** a paired sealed baseline now exists for both 6/8 and 3/8. It is null (deepseek z = 0; lingsante z = −1.0), so the earlier counts remain observations rather than effects. The sealed README's separate determinism pilot (same answers scored twice under two freezes) is still open.

---

## 8. Language compliance

All reported values are absolute rates, paired statistics, CIs and costs. No relative improvement, unpaired significance claim, "self-improving" label, generalisation, "state of the art" comparison, internal-set validation claim or global default-deny security claim appears in this report.

---

## 9. Post-review correction notice (2026-11-27)

A delegated senior-engineering review of the G1 artifacts (`reviews/g1-grid-senior-review.md`) found a **sign-convention inversion** in `pairedDifferences(baseline, treatment)`, which returns `treatment − baseline`. The E1/E2 selection harness and the first G1 draft passed arm arguments in the opposite order while labelling comparisons "first − second". Corrections applied here:

- **§2 paired comparisons and six-model screening:** every reported paired mean difference, z and CI endpoint is negated relative to the stored `selection-report.json` values. Absolute rates, trial counts, |z| magnitudes and null verdicts are unchanged. `ling-3.0-flash` E1 was previously described as a degradation (z = −1.8209); under the corrected convention it is an observed improvement (z = +1.8209, CI [0.0417, 0.5417]) that still fails the 1.96 threshold and is not replicated.
- **§2 register rows E1/E2:** the summary z values are corrected to gpt E1 +1.0, deepseek E1 −0.4237, deepseek E2 +1.3229 so they agree with the corrected table. **§"Lingsante sealed confirmation":** the selection z of +1.5275 is qualified as the earlier inverted convention (corrected: −1.5275); the sealed observation is unchanged.
- **G1 §1/§2/§3 rows and `g1-grid-v14-…/g1-report.json`, `run-report.md`, `g1-decision.md`:** native − dsh values are now −0.125 (z = −0.5517, CI [−0.500, 0.250]) and −0.250 (z = −1.5275, CI [−0.625, 0]) — the negations of the first draft. DSH passed more tasks in the observed pairs; both remain null.
- **Harness fixes:** `run-e1e2.mjs` and `run-g1-grid-v14.mjs` now pass arms in the order that makes the computed difference match the label, with a comment recording the convention.
- **Stale statements removed:** the earlier "no cross-runtime arm was run" and "no second runtime" wording in §1 and gate G4 is replaced by the actual G1 status.
- **Provenance:** the DSH fix, corrected harness and all G1 artifacts are committed in `f30969f46e0fe3eac8892162e8cf4639fdfeb48d`. The pre-run commit `86576a81349e31d1ac8f05ae63c95054954f03f8` is retained in the run artifacts as execution-time metadata; the `sourceCommit` fields recording `f30969f…` are added in the following commit.

No result in this report changes from null to significant, and no capability claim is added. The other findings of the review (cost wording, validity-gate recording, preflight disclosure) are addressed in the G1 run report.
