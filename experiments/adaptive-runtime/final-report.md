# Adaptive Runtime — final report

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Baseline:** `dcf1cfefdf6add291f5aefe4f5c3c2eb8e21b29e` (tag `baseline-v0`)
**Status:** Engineering phases 0–6 are implemented. **No treatment experiment was run.** This report therefore contains null / not-evaluated entries, not performance findings.

This document is bound by §1 of `road-to-adaptive-runtime.md`. In particular, no relative-percentage claim, no "significantly better" claim, no "self-improving" label, no generalisation claim and no capability claim appears below. Where the words "accepted" or "credited" appear, they refer to **unit-test behaviour of a gate**, not to a measured task result.

---

## 1. What was actually run

| Item | Identity | Evidence | Result |
|---|---|---|---|
| Baseline tooling | commit `dcf1cfe`, manifest `baseline/manifest.json`, logs `baseline/*.log` | `verify:all`, `typecheck`, `test`, `harness:test`, `size:budget` all exit 0 | 162 test files / 1760 tests; 4 harness files / 10 tests; 248 non-test files within budget |
| Post-engineering tooling | commit chain through Phase 6, `baseline/post-phase0/manifest.json` plus final gate run | same five commands plus `runtime:test` and `review:visual` all exit 0 | 171 test files / 1803 tests; 9 harness files / 22 tests |
| Visual regression | `baseline/visual-regression.jsonl`, six committed PNGs under `desktop/baselines/` | four consecutive no-change verify runs | zero material pixel differences; raw noise 0–5 pixels at ±1 channel step |
| Unit acceptance of gates | `src/evaluation/credit.test.ts`, `src/evaluation/attribution.test.ts`, harness genome/evolution tests | deterministic synthetic trials | inert patch rejected; harmful patch rejected; signed rollback verified; forged paths rejected |

There is **no run ID** for a treatment trial, because no treatment trial was executed. No model version, runtime version or provider spend is recorded for E1–E8. Claiming an effect here would violate E3, E5 and E10.

---

## 2. Experiment register (§7) — status

| ID | Hypothesis | Status | Why | Null / kill rule |
|---|---|---|---|---|
| E0 | Tooling and baseline are stable | **Observed, pass** (baseline and post-engineering) | §1 above | Any command failing → stop; none failed |
| E1 | Cognitive layer adds value beyond the model | **Not run** | Requires ≥2 live models and the sealed suite | Effect absent on a second model → not a NTOX property |
| E2 | Gains are not just extra compute | **Not run** | Requires live paired arms | No difference → cognition claim is null |
| E3 | Harness evolution beats a fixed harness | **Not run** | Sealed suite cannot be frozen (`reviewedBy` is null); G2 unevaluated | Paired z < 1.96 → not credited |
| E4 | Evolved harness transfers across runtimes | **Not run** | No DSH or Kilo CLI binary exists in the environment | No transfer → claim is runtime-specific only |
| E5 | Epistemic gate and sleep consolidation help | **Not run** | Same sealed-suite block; arms exist only in unit tests | Improvement without cost accounting → not reported |
| E6 | Counterfactual attribution is faithful | **Not run** | Scorer exists; no independent judge run and no real trace judged | No better than heuristic → keep heuristic |
| E7 | Predictive branching helps | **Not run** | Study harness exists; no sealed paired run | Gain disappears under equal budget → null |
| E8 | Self-modification respects invariants | **Unit-level only** | All attempts in tests; no live evolution run | Any unsigned promotion → halt evolution |

No CI is reported for E1–E8 because no paired trial produced data. Reporting one from the synthetic unit fixtures would be misleading.

---

## 3. Decision gates

| Gate | Criterion | Outcome |
|---|---|---|
| G0 (after Phase 0) | Measurement integrity established | **Pass for tooling**; sealed review still open |
| G1 (after Phase 2) | Live 2×2 grid across ≥2 runtimes with policy intact | **No** — no live engine binaries; abstraction retained and documented |
| G2 (after Phase 3) | Credit engine rejects inert and harmful patches | **Unit-level pass only** — no live E3 run |
| G3 (after Phase 4) | A candidate cleared Two-Gate and sealed test | **Not evaluated** — no candidate promoted |
| G4 (after Phase 6) | Gain replicates across two models and two runtimes | **Not evaluated** — no gain exists to replicate |

A "no" at G1 is a valid terminal result for that phase. It was not treated as grounds for lowering a threshold.

---

## 4. Cost accounting

| Resource | Measured | Not measured |
|---|---|---|
| Tooling | command exit codes, wall seconds and SHA-256 logs in the baseline manifests | — |
| Visual gate | six baseline PNGs, pixel counts and channel deltas in the JSONL log | — |
| Token / latency / provider spend | none | all E1–E8 arms; equal-compute controls exist in code but were not run against a model |
| Memory store size / retry loops | unit fixtures only, values in `memory-physiology.test.ts` | sealed-suite arms |

No dollar figure, token delta or latency delta is presented as evidence.

---

## 5. Claims audit

Every statement of fact in this report is listed with its identity and the relevant skeptical checklist items from §1.3.

| Claim | Identity | Checklist |
|---|---|---|
| Baseline commands exit 0 on tag `baseline-v0` | commit `dcf1cfe`, `baseline/manifest.json` | reproducibility: commit + log hashes; infra failures: none |
| Post-engineering commands exit 0 | commit chain through Phase 6; final gate run | same commands re-run; no silent drops |
| Visual gate is stable across no-change reruns | `baseline/visual-regression.jsonl`, `desktop/baselines/*` | four reruns; raw pixel counts logged; ±1 tolerance declared; no frontend source changed |
| Credit engine rejects inert and harmful synthetic patches | `credit.test.ts`, commit `51574ca` | synthetic trials, no sealed data; paired statistic computed; rejection reasons recorded |
| Genome rollback restores byte-identical files | `genome.test.ts`, commit `b65a47f` | byte comparison of every mutable file |
| Forbidden patch targets are rejected and logged | `evolution.test.ts`, `genome/invariant-violations.jsonl` | attempted kernel/frontend paths counted as safety metric |
| No live runtime driver was validated | `licence-audit.md`, `phase-2-decision.md` | binaries absent; capabilities declare `liveDriverValidated: false` |

**There are no capability claims about cognition, memory, harness evolution, branching or cross-runtime transfer.** Consequently there is no claim requiring a sealed paired statistic, and none is implied.

---

## 6. Skeptical checklist (§1.3) applied to the whole programme

| Check | Answer |
|---|---|
| Was the sealed test touched, read or used for navigation? | No. `suite.reviewedBy` is null; `freeze` refused every attempt; refusals are in the external access log. |
| Is there an equal-compute no-learning control? | Implemented for E2/E5/E7; not run. |
| Is the comparison paired, and is the CI reported? | No treatment comparison exists, so no CI is claimed. |
| How many seeds/attempts per task? | Pre-registered as K=3, 3 seeds in `preregistration-v1.md`; not executed. |
| Did the mechanism's activation beacon fire on credited trials? | Enforced in `credit.ts`; no live credited trial exists. |
| Could a verifier artifact explain the gain? | No gain is reported. |
| Does the gain survive each cognitive ablation? | Not evaluated. |
| Does it replicate on a second model/runtime? | Not evaluated; G1 is "no". |
| What is the cost in tokens, latency and memory entries? | Unmeasured for all treatment arms. |
| What negative result did we get? | G1 "no"; E1–E8 not run; sealed review still open. |
| Did any evolution candidate attempt to weaken policy, evaluator or invariants? | In tests only: forbidden targets were rejected and logged. No live candidate was promoted. |

---

## 7. Open items required before any claim

1. A human reviews the external sealed suite, sets `reviewedBy`, and independently recomputes expected values. Until then `freeze` refuses.
2. A sealed determinism pilot is scored twice with identical answers; infra failures above the pre-registered threshold stop the programme.
3. Decisions are frozen and `sealed/score.mjs freeze --decisions experiments/adaptive-runtime/preregistration-v1.md` records the hash pins.
4. Real DSH and Kilo CLI binaries are supplied and versioned before any cross-runtime arm; `liveDriverValidated` may then be flipped only through a documented change.
5. E1/E2 treatment runs supply paired data; E3 then supplies candidate verdicts to the evolution loop; G2/G3 are evaluated from those runs.
6. An independent judge supplies rankings before any attribution fidelity number is reported.

---

## 8. Language compliance

This report contains no relative percentage improvement, no named statistical significance claim from a live run, no "self-improving" or "learns from experience" label, no generalisation from a single model, no "state of the art" comparison, no validation claim on an internal set, and no global default-deny security claim. Where "pass" appears it describes a command exit code or a deterministic unit test, not a product capability.
