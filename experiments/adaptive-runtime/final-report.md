# Adaptive Runtime — final report

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Baseline:** `dcf1cfefdf6add291f5aefe4f5c3c2eb8e21b29e` (tag `baseline-v0`)
**Live runs:** `e1e2-2026-11-27T10-30-44-399Z` (confirmatory design), `e1e2-2026-11-27T10-49-10-118Z` (six-model screening)
**Status:** Engineering phases 0–6 are implemented. E1/E2 and one sealed confirmation were executed. No cognitive-layer or learning effect was detected at the pre-registered threshold. E3–E8 remain unevaluated.

This document is bound by §1 of `road-to-adaptive-runtime.md`. No relative-percentage improvement, unpaired significance claim, generalisation, capability label or "state of the art" claim appears below.

---

## 1. What was run

| Item | Identity | Evidence | Result |
|---|---|---|---|
| Baseline tooling | commit `dcf1cfe`, `baseline/manifest.json` | five baseline commands | all exit 0; 162 files / 1760 tests |
| Post-engineering tooling | final gate run | same commands plus `runtime:test`, `review:visual` | all exit 0; 173 files / 1808 tests |
| Visual regression | `baseline/visual-regression.jsonl`, `desktop/baselines/*` | four no-change reruns | zero material pixel differences |
| E1/E2 selection run | `e1e2-2026-11-27T10-30-44-399Z`, `results/<run>/selection-report.json`, `trials.jsonl` | 432 live trials, 2 models, 3 arms, 8 tasks, K=3, 3 seeds | no comparison cleared paired z ≥ 1.96 |
| Sealed confirmation | freeze `seal-e9c642b1`, `results/<run>/sealed-report.json` | one score after decisions frozen | 6/8 tasks passed for the selected model/arm |
| Six-model screening | `e1e2-2026-11-27T10-49-10-118Z`, `results/<run>/selection-report.json` | 432 trials, 6 models, 1 seed (documented deviation) | no comparison cleared z ≥ 1.96 |
| Lingsante sealed confirmation | `sealed-lingsante-2026-11-27T11-01-26-278Z`, `results/<run>/confirmation-report.json` | fresh freeze `seal-628f045b`, one score, 8 API calls | 3/8 tasks passed; USD 0.00041922 |
| Result reviews | `reviews/e1e2-run-senior-review.md`, `reviews/six-model-screening-review.md`, `reviews/lingsante-sealed-review.md` | senior-engineering review skill | approve null/observation reporting with conditions; reject any capability claim |

No evolved candidate was promoted. No cross-runtime arm was run: no DSH/Kilo CLI binaries were available.

---

## 2. Experiment register (§7) — status

| ID | Status | Result |
|---|---|---|
| E0 | Observed, pass | Baseline and post-engineering commands exit 0 |
| E1 | **Run** | Null at the pre-registered threshold. Best paired z = 0.4237 (deepseek-chat, cognitive − kernel-only); gpt-4o-mini paired z = −1.0. Both CIs include 0 |
| E2 | **Run** | Null. gpt-4o-mini z = 0, deepseek-chat z = −1.3229 (learning − equal-compute); both CIs include 0 |
| E3 | Not run | No evolved candidate; G2 not evaluated in a live run |
| E4 | Not run | No DSH/Kilo binaries; no transfer claim |
| E5 | Not run | Sealed-suite arms not executed; physiology remains unit-tested only |
| E6 | Not run | No independent judge ranking; no fidelity number |
| E7 | Not run | Branching study harness only; no sealed paired run |
| E8 | Unit-level only | All promotion attempts in tests; no live promotion |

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
| gpt-4o-mini E1 cognitive − kernel | 8 | −0.0139 | −1.0000 | [−0.0417, 0] | not cleared |
| deepseek-chat E1 cognitive − kernel | 8 | +0.0139 | +0.4237 | [−0.0417, 0.0833] | not cleared |
| gpt-4o-mini E2 learning − equal-compute | 8 | 0 | 0 | [−0.375, 0.375] | not cleared |
| deepseek-chat E2 learning − equal-compute | 8 | −0.0556 | −1.3229 | [−0.1389, 0] | not cleared |

All four CIs include 0. No direction is consistent across the two models for E1, and E2 is null or negative on both. These are selection-set observations on two named models; they are not generalised.

### Sealed confirmation

Scored once after the decision file was frozen: freeze `seal-e9c642b1`, 6/8 tasks passed, model `deepseek/deepseek-chat`, arm `cognitive`, timestamp `2026-11-27T10:33:14.769Z`. This is a single confirmation score with no paired sealed baseline, so it does not by itself support a capability claim.

---

## Six-model screening (one seed, 24 trials per cell)

| Model | kernel-only | cognitive | equal-compute no-learning | E1 paired z | E2 paired z |
|---|---:|---:|---:|---:|---:|
| tencent/hy4-flash | 15/24 | 13/24 | 15/24 | +1.0000 | +1.0000 |
| inclusionai/lingsante-3.1-air-vl | 12/24 | 10/24 | 11/24 | +1.5275 | +0.5517 |
| inclusionai/ling-3.1-flash | 6/24 | 7/24 | 10/24 | −0.4237 | +1.4256 |
| inclusionai/ling-3.0-flash | 8/24 | 14/24 | 13/24 | −1.8209 | −0.4237 |
| mistralai/mistral-nemo | 6/24 | 5/24 | 6/24 | +1.0000 | +1.0000 |
| nex-agi/nex-n2.6 | 15/24 | 15/24 | 15/24 | 0 | 0 |

The largest positive paired z was +1.5275 (lingsante E1), below the pre-registered 1.96. `ling-3.0-flash` E1 had paired z −1.8209 with 95% CI [−0.5417, −0.0417], an observed degradation on that model. One infrastructure failure occurred in `tencent/hy4-flash::cognitive` and was counted in the denominator. No sealed score was requested in this screening. Full report: `results/e1e2-2026-11-27T10-49-10-118Z/run-report.md`.

---

## Lingsante sealed confirmation (fresh freeze)

Run `sealed-lingsante-2026-11-27T11-01-26-278Z`, freeze `seal-628f045b`, model `inclusionai/lingsante-3.1-air-vl`, cognitive arm. Result: **3/8 tasks passed** (`seal-02`, `seal-03`, `seal-08`). Per-call cost was logged to `results/<run>/cost-ledger.jsonl`; total API cost **USD 0.00041922** across 8 calls (329–444 tokens each).

This is a single sealed score with no paired baseline, and the model was selected on a screening z of 1.5275 that did not clear the threshold. It is reported as an observation only. No capability, transfer or improvement claim follows from it.

---

## 3. Decision gates

| Gate | Criterion | Outcome |
|---|---|---|
| G0 | Measurement integrity | Pass for tooling and for the executed run |
| G1 | Live 2×2 grid across ≥2 runtimes | **No** — two live models but no second runtime; abstraction retained |
| G2 | Credit engine rejects inert/harmful patches | Unit-level pass; no live E3 run |
| G3 | Candidate cleared Two-Gate and sealed test | Not evaluated; no candidate promoted |
| G4 | Replication across two models and two runtimes | Not evaluated; no gain to replicate |

---

## 4. Cost accounting

| Resource | Measured |
|---|---|
| API tokens | 9,170–12,690 per 72-trial cell; exact per-arm totals above |
| API cost | USD 0.00195–0.005232 per cell; total ≈ USD 0.0234 |
| Wall time | recorded in `results/<run>/run-e1e2-full.log` |
| Latency | not analysed as an outcome |
| Memory store size / retry loops | not part of E1/E2; E5 not run |

Filler matched the 32-whitespace-token cognitive context by estimate; total API tokens differ slightly between arms because model output length varies. This is a reported limitation, not a claim of exact compute matching.

---

## 5. Claims audit

| Claim | Identity | Checklist |
|---|---|---|
| Baseline and engineering commands exit 0 | commits `dcf1cfe` → `70b8b6d`, manifests | logs and hashes; no silent drops |
| Visual gate stable across no-change reruns | `baseline/visual-regression.jsonl` | four reruns; tolerance declared |
| No paired effect detected in E1/E2 | run `e1e2-2026-11-27T10-30-44-399Z` | paired z, CIs, absolute rates, cost, 0 infra failures, null-result section |
| Sealed confirmation 6/8 | freeze `seal-e9c642b1` | scored once; decisions hash pinned; single score not treated as paired |
| Result review approved null reporting with conditions | `reviews/e1e2-run-senior-review.md` | delegation recorded; token-matching caveat explicit |

**No capability claim is made** for cognition, memory, harness evolution, branching or cross-runtime transfer.

---

## 6. Skeptical checklist (§1.3)

| Check | Answer |
|---|---|
| Was the sealed test touched during selection? | No; freeze occurred after the selection decision was written |
| Equal-compute no-learning control? | Present for E2; token totals approximate, not exact; result null |
| Paired comparison and CI? | Yes for E1/E2 selection; CIs include 0 |
| Seeds / attempts? | 3 seeds, 3 attempts per task; 0 infra failures |
| Activation beacon on credited trials? | No credited trials in this run; gate exists in code |
| Verifier artifact explanation? | No gain reported; two tasks failed in both arms |
| Ablations? | E3–E7 not run |
| Second model / runtime? | Two models tested; no second runtime; G1 no |
| Cost in tokens/latency/memory? | Tokens and USD reported; latency and memory not analysed |
| Negative result written down? | Yes: all four paired comparisons failed the threshold |
| Invariant violations in evolution? | Tests only; no live promotion |

---

## 7. Open items

1. E5, E7 and E3 need live sealed paired runs; E6 needs an independent judge.
2. E4 needs real DSH/Kilo CLI binaries and a second runtime.
3. The equal-compute control should be tightened so API token totals match exactly, not approximately.
4. A paired sealed baseline would make the 6/8 confirmation interpretable as an effect; the current single score is not.

---

## 8. Language compliance

All reported values are absolute rates, paired statistics, CIs and costs. No relative improvement, unpaired significance claim, "self-improving" label, generalisation, "state of the art" comparison, internal-set validation claim or global default-deny security claim appears in this report.
