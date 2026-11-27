# Pre-registration v6 — E5 memory physiology on sealed tasks

**Status:** registered 2026-11-27 **before** any E5 API call, freeze or sealed access. Does not amend v1–v5. New run IDs and new freezes required.

**Commit:** `e3cb5bfb312094b94cae6f127889e75c70f63c44` is the commit that will contain this file; code under test is unchanged from the v5 run (no `src/` change since `46d423fd1218c7df288f6c51be2c4ef6491708bb`).
**Harness under test:** `src/evaluation/memory-physiology.ts`, `src/memory/physiology.ts`. Both are opt-in; no default cognitive behaviour is changed.

## 1. Hypothesis and arms

**Hypothesis:** conditional retrieval and periodic consolidation change sealed pass rate relative to always-retrieve, under a fixed context-token budget.

| Arm | Definition |
|---|---|
| `always-retrieve` | Retrieves the first three seeded episodes for every task; no consolidation |
| `gated` | Epistemic gate decides retrieve/skip; skipped retrieval is padded with neutral filler to the same budget; no consolidation |
| `gated+sleep` | Same gate, plus deterministic consolidation every 4 completed tasks |

The epistemic gate is the shipped transparent rule `expectedGain = uncertainty × min(1, available/5)`, with `retrievalCost = 0.2`, `retrievalLimit = 3`, `intervalTasks = 4`. No trained control head and no hidden state.

## 2. Design (binding)

| Item | Frozen value |
|---|---|
| Tasks | All 8 sealed tasks; no subset, no reordering |
| Task mapping | `PhysiologyTask.query` = sealed `task.prompt` + JSON input; `uncertainty` = 0.9 for even task index and 0.1 for odd index, by position in the suite as loaded. Fixed before the run, not tuned on results |
| Store seed | Three fixed episodes, identical across every arm and model: `the ledger value for harbor is blue-ember`, `the ledger value for cedar is navy-ember`, `ledger verification guidance for ember`. `storeFactory` recreates this state per arm |
| Models | `inclusionai/lingsante-3.1-air-vl` and `deepseek/deepseek-chat` |
| Sampling | temperature 0.2, seed 101, `max_tokens` 256, identical in all arms |
| Unit of pairing | Sealed task ID |
| Trial count | 8 tasks × 3 arms × 2 models = 48 API answer calls |
| Primary comparisons | Per model: `gated − always-retrieve` and `gated+sleep − always-retrieve`, paired by task ID |
| Statistic | Paired z = mean(diff)/(sample sd/√n); two-sided 95% bootstrap percentile CI (`bootstrapCI`, seed 1337, 2000 resamples). Absolute rates and differences only |
| Secondary | Context tokens per arm, store size bytes, retry-loop count, consolidation reports, API tokens and cost per call |
| Infra failures | Counted in the denominator; at most two retries; never silently dropped |
| Early stopping | None. Fixed n = 8 per arm per model |
| Claim threshold | z ≥ 1.96, same sign on both models, and both comparisons consistent; otherwise observation only |
| Multiplicity | Four primary contrasts total (2 comparisons × 2 models). Any single clearing is an observation, not a claim |

**Seal mechanics.** As in v5, one score per freeze is permitted. Each (model × arm) cell gets a distinct fresh store and freeze: six stores, six freezes, one score each. All six freezes are written before any model call and pin this v6 file plus byte-identical suite and verifier hashes. Pairing is by task ID within a model. No earlier freeze is re-scored. One operator-delegated token is used for all six freezes; only its hash is stored.

**Scoring authority.** The harness runner returns a placeholder pass value only to satisfy its interface. The authoritative pass result is produced by `sealed/score.mjs`. Harness-reported pass rates are not used as findings.

## 3. Procedure order

1. This file written and its hash fixed.
2. Six fresh stores created; suite/verifier byte identity checked.
3. Six freezes written. **All complete before any model call.**
4. `runPhysiologyArms` invoked per model with the frozen task mapping and seeded store factory; answers written to per-task files in each cell's answer directory.
5. Each freeze scored exactly once.
6. Paired comparisons and secondary metrics computed from the score reports and the per-call ledger.

## 4. Decision rules

- If no contrast clears z ≥ 1.96: report null with rates, z, CI, cost, store metrics and consolidation counts.
- If one contrast clears: report as a single-model or single-contrast observation; no capability claim.
- If contrasts clear on both models with the same sign: still report as paired sealed observations; no capability claim until the equal-compute limitation below is addressed and the delegated review approves.
- A negative difference with CI excluding 0 is reported as an observed degradation on that model.

## 5. Limitations that must appear in any report citing this run

- Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty.
- The retrieval items are three fixed synthetic episodes unrelated to the sealed tasks; the test is about whether conditional retrieval/consolidation changes behaviour under equal context tokens, not about memory quality.
- Equal compute holds at the harness context-token level (fixed budget plus filler padding), **not** at the API token level: output length varies between calls. API tokens are logged and reported separately.
- The uncertainty schedule is an assumption, not a calibrated estimate.
- Consolidation clustering is keyword-based; cluster noise is unmeasured.
- One answer per task (K=1); no latency or wall-clock analysis.
- Senior review is agent-performed under explicit operator delegation, not independent human review.
- No second runtime; no DSH/Kilo CLI binary was available.

## 6. What this does not claim

No claim about cognition, learning, sleep consolidation as a biological analogue, self-improvement, cross-runtime transfer, or any E1–E4/E6–E8 result. E5 status changes from "not run" to "run"; the result may still be null.
