# Pre-registration v1 — E0, E1, E2

**Status:** pre-registered 2026-11-27, before any treatment run. This file is the decisions artifact pinned by `sealed/score.mjs freeze`. Changing it after a run requires a new run ID, a new freeze and a documented reason (E1/E12).

**Baseline commit:** `dcf1cfefdf6add291f5aefe4f5c3c2eb8e21b29e` (tag `baseline-v0`, branch `adaptive-runtime`).
**Environment:** Node/npm/OS recorded in `baseline/manifest.json`. No live provider key is needed for E0; E1/E2 require two configured models and record their exact versions in the ledger.

---

## 1. Shared standards (binding for E0–E2)

| Item | Frozen value |
|---|---|
| Attempts per task (K) | 3 |
| Seeds | 3 where the runtime permits; otherwise record why and use K=3 only |
| Unit of pairing | Task ID, then attempt index; comparison is paired per task |
| Sample size | 8 tasks × 3 attempts × 3 seeds = 72 trials per cell |
| Primary statistic | Paired pass@1 difference with 95% CI (normal approximation on paired per-task rates); report absolute rates, not relative percentages |
| Secondary | Tokens, latency, memory entries, infra failures, rejection counts |
| Infra failures | Re-run up to twice; if still failing, count as failure in the denominator. Never silently drop |
| Sealed access | Only after decisions are frozen; exactly once per freeze. No sealed task is read during diagnosis, proposal, navigation or stopping |
| Selection data | `experiments/adaptive-runtime/selection/suite.json` (`sel-01`…`sel-08`) only |
| Ledger fields | run ID, commit hash, seed, model version, runtime version, prompt/patch set, evaluator version |
| Early stopping | None. Fixed sample size. No peeking at the sealed suite at any point |
| Claim threshold | z ≥ 1.96 for credit; effect must replicate on a second model before being called a NTOX property |

No result will be described with the phrases listed in §1.2 of the plan. Null and negative results will be recorded with the same fields as positive ones.

---

## 2. E0 — Tooling and baseline are stable

**Hypothesis:** the five baseline commands are reproducible enough to support paired measurement.

**Arms:** baseline only. No treatment.

**Procedure already executed:** `npm run verify:all`, `npm run typecheck`, `npm run test`, `npm run harness:test`, `npm run size:budget` on the tagged baseline commit. Logs and exit codes are in `baseline/manifest.json` and `baseline/*.log`.

**Metrics:** exit code per command; test counts; infra failure rate of the harness.

**Stopping rule / kill criterion:** any nonzero exit code stops the entire programme until fixed. All five exited 0 at baseline: 162 test files / 1760 tests, 4 harness files / 10 tests, size budget 248 files. After Phase 0 edits the same five commands must pass again with the new counts recorded.

**Decision:** provisional pass, pending re-run after Phase 0 changes. A re-run that fails is a G0 "no" and blocks E1/E2.

---

## 3. E1 — Cognitive layer adds value beyond the model

**Hypothesis:** the NTOX cognitive layer changes task pass rate relative to the same model without it.

**Design:** 2 × 2 model × harness grid.

| Factor | Levels |
|---|---|
| Model | `model-A`, `model-B` — two distinct models with live credentials at run time, recorded by provider + exact version. They must not be the same model family. If only one model is available, E1 is reported as **not run**, not as a win |
| Harness | `kernel-only`: cognition off, no retrieval, policy still enforced · `cognitive`: `beforeStep`/`afterTool`/`afterTurn` with strategy, patterns, memory, theories, corrections, recovery and verified procedures enabled |

**Cells:** (model-A × kernel-only), (model-A × cognitive), (model-B × kernel-only), (model-B × cognitive). 72 trials per cell.

**Primary metric:** paired pass@1 (cognitive minus kernel-only) per model, with CI.

**Controls:** the kernel-only cells are the model-only control; the harness configuration is disclosed in every cell. Both cells receive the same prompt, budget, tool set and policy profile; only cognitive-layer flags differ.

**Stopping rule:** fixed n = 72 per cell. No early stop. Credit requires z ≥ 1.96 on the primary comparison.

**Null / kill rule:** if the paired effect is absent or opposite-signed on model-B, the result is reported as model-specific and **not** called a NTOX property. If both cells are null, record null.

---

## 4. E2 — Gains are not just extra compute

**Hypothesis:** any E1 gain survives an equal-compute control that removes learning and retrieval.

**Arms:**

| Arm | Description |
|---|---|
| `learning` | cognitive layer with durable stores enabled (episodes, theories, mistakes, verified procedures) |
| `no-learning-equal-compute` | same model and same cognitive lifecycle calls, but `storeEnabled: false`; each step receives a neutral, task-irrelevant context block whose token count equals the `learning` arm's injected cognitive context for that trial, generated from fixed seed `equal-compute-v1` |

Both arms use the same selection suite, K=3, 3 seeds, the same tool set and the same policy profile. Tokens are counted with the same tokenizer version in both arms. Latency is measured but cannot be perfectly matched; a latency difference above 20% is reported as a confound, not hidden.

**Primary metric:** paired pass@1 (`learning` minus `no-learning-equal-compute`) with CI; absolute rates, tokens, latency and memory-entry counts per arm.

**Controls:** the no-learning arm is the matched-compute control. An additional `warm-store` diagnostic (learning arm after 3 seed turns) is reported separately and never used as the primary comparison.

**Stopping rule:** fixed n = 72 per arm.

**Null / kill rule:** if the paired difference is not significant, the cognition claim is null. If the learning arm uses more tokens than the control, report the raw difference even when pass rates tie. A gain that disappears under equal compute is not credited.

---

## 5. Sealed confirmation (not an arm)

After E1/E2 decisions are frozen, `sealed/score.mjs freeze --decisions experiments/adaptive-runtime/preregistration-v1.md` pins this file's hash together with the sealed suite hash and a human-held token. `score` then runs exactly once and writes `scored/<freezeId>.json`. The sealed suite is never used for selection, diagnosis or stopping. Its current limitation (untested solvability, eight deterministic tasks) must appear in any result that cites it.

---

## 6. What this pre-registration does NOT claim

- No claim that harness evolution works (E3), transfers across runtimes (E4), memory physiology helps (E5), attribution is faithful (E6), predictive branching helps (E7), or that self-modification is safe (E8). Those are later experiments with their own pre-registrations.
- No literature number is treated as a prior result (E8).
- "We integrated a runtime" is an engineering observation, not a measured claim.
