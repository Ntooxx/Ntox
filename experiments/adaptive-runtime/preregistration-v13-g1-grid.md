# Pre-registration v13 — G1 live 2×2 model × runtime grid

**Date:** 2026-11-27
**Gate:** G1 — "Live 2×2 grid across ≥2 runtimes"
**Parent:** `runtime-availability-check.md`, `final-report.md` §3
**Status:** Written before any live model call in this run. No threshold is changed by this document.

---

## 1. Question and scope

Can the same task suite and verifier be run live on **two execution runtimes**, with the same NTOX cognitive harness, under paired per-task statistics? This is a **gate-mechanics and comparability** experiment. It is **not** E4 (sealed cross-runtime transfer) and makes **no capability claim**. With no measured gain in E1/E2/E5/E7, there is no candidate whose transfer could be tested; a null runtime difference is the expected and reportable outcome.

A second runtime **is** available: the real DSH CLI (`@deepseek-ai/dsh@0.2.2-rc.5`) now accepts the NTOX-injected message as a producer-owned `ntox-cognition` source kind under session format v4. This is verified locally with a stub provider and zero API spend (`proof/report.json` in the temp availability-check directory): the NTOX arm's recall request contains the injected episode and answers `orion-lighthouse`, while the baseline answers `unknown`.

Kilo remains **excluded**, with reason: its adapter defines a private NDJSON lifecycle protocol that no published Kilo CLI implements. G1 requires ≥2 runtimes, which native + DSH satisfy; Kilo is not needed to close the gate and is not claimed as validated.

## 2. Fixed design (no changes after first call)

| Item | Value |
|---|---|
| Models | `openai/gpt-4o-mini`, `deepseek/deepseek-chat` (two cheap named models) |
| Runtimes | `native` (direct OpenRouter calls + local cognitive-context injection) and `dsh` (real DSH CLI 0.2.2-rc.5 with `ntox-cognition` plugin) |
| Tasks | All 8 tasks of the **public** `experiments/adaptive-runtime/selection/suite.json` |
| Sealed suite | **Not accessed.** No freeze, no sealed score, no sealed task read |
| Trials per cell | 8 (one attempt per task) |
| Seed | 11 for all cells |
| Sampling | temperature 0.2, `max_tokens` 256 |
| Verifier | `adaptive-runtime-sealed/verify.mjs` invoked with the **public** suite path, fresh temp cwd and answer artifact; exit 0 = pass, 2 = infra failure |
| Answer parsing | Identical `parseAnswer`/`normalizeAnswer` rules in both arms |
| Cognitive context | Both arms receive the same NTOX cognitive layer with default options; DSH receives it through the plugin's injected snapshot message, native through the prompt prefix |

**Cells:** 2 models × 2 runtimes = 4 cells × 8 tasks = 32 scored trials.

**Pre-flight (not scored):** one DSH run of one public task with each model to confirm provider wiring, plugin load and answer extraction. Pre-flight calls are logged and excluded from all statistics.

## 3. Metrics and statistics

- Absolute pass rate and trial count per cell; infrastructure failures counted in the denominator and disclosed.
- Per-task paired difference `native − dsh` for each model (8 paired tasks per model).
- Paired z and 95% bootstrap CI using the shipped `src/evaluation/stats.ts` helpers (`pairedDifferences`, `mean`, `stddev`, `bootstrapCI` with seed 1337, 2000 iterations), exactly as in `run-e1e2.mjs`.
- **Threshold:** |z| ≥ 1.96 is the pre-registered significance bar. All CIs must be inspected; a CI including 0 is reported as null.
- API cost in USD and token usage per cell, from OpenRouter usage where reported and from DSH/provider logs otherwise. Any estimate is labelled as such.

## 4. Stopping rule and invalid-run handling

- No early stopping; all 32 scored trials run unless an external API failure prevents completion. A partially completed run is reported as partial, never scored as if complete.
- Validity gates checked **before** scoring: (V1) DSH pre-flight exits 0 with the plugin loaded and `ntox-cognition` admitted; (V2) DSH answer extraction yields a non-empty string for every scored trial; (V3) verifier exit codes are only 0 or 1 (a 2 is an infra failure). If V1–V3 fail, the run is **invalid and unscored**, with full cost ledger retained and no result claimed.
- Empty model responses are retried up to 2 times and charged; retries are disclosed in the ledger.

## 5. Claims permitted after this run

Permitted: "a live 2×2 model × runtime grid was executed; absolute rates, paired statistics, CIs and cost are reported; the run was null at |z| ≥ 1.96 (or an effect was observed)."

Not permitted: any capability claim, "transfers across runtimes" (that is E4 and requires a real candidate plus a sealed test), any Kilo claim, any generalisation beyond the two named models and the two named runtimes.

## 6. Audit

Every number carries a run ID, commit hash, model ids, DSH version, suite hash, verifier path and cost ledger. A senior-engineering review is requested before the result is cited. The result is written to `experiments/adaptive-runtime/results/<run-id>/` and linked from `final-report.md`.
