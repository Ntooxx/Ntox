# Phase 5 decision record — Memory physiology

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Parent:** Phase 4 commit `b65a47f`
**Decision:** Arms implemented and unit-tested. **No sealed-suite measurement has been run**, so E5 is **not evaluated**. No result is reported for retrieval gating or sleep consolidation.

---

## Delivered

- `src/memory/physiology.ts`
  - **Epistemic gate:** `expectedGain = uncertainty × min(1, available/5)`; retrieve only when it exceeds a caller-supplied `retrievalCost`, and choose the populated tier (episodic / semantic / procedural). A transparent rule — no trained control head, no hidden state.
  - **Sleep consolidation:** deterministic keyword clustering of recent failures, one distilled constraint per cluster, promotion of recurring rules, decay of unused rules, deletion of weak rules and deletion of raw clustered episodes. Runs only at a pre-registered task interval.
  - `PhysiologyStore` abstraction with an in-memory implementation and an adapter over the real `MemoryStore` (rules persist in `NTOX_DIR/cognition/physiology-rules.json`; episodes are deleted through the store's own API).
- `src/evaluation/memory-physiology.ts` — the three ablation arms `always-retrieve`, `gated`, `gated+sleep`, with a fixed retrieval-token budget pinned once per run and padding on skipped retrieval. Equal compute therefore holds even after consolidation shrinks the store. Each arm records pass rate, tokens, store size, retry-loop count, consolidation reports and a memory-size-vs-accuracy curve.
- All arms are opt-in. No change was made to `NtoxCognitiveLayer` or any default memory behaviour.

## Acceptance evidence (unit level)

| Requirement | Evidence |
|---|---|
| Three arms exist and are separable | `memory-physiology.test.ts` runs all three with identical seeded `storeFactory` state |
| Equal compute | Fixed token budget plus filler padding; `equalCompute === true` asserted |
| Store size and retry loops reported | Every arm and every curve point carries `storeSizeBytes` and `retryLoops`; `recordRetry()` makes the counter writable |
| Gating is auditable | `physiology.test.ts` asserts skip/retrieve thresholds, tier choice and reason strings |
| Consolidation records what it did | Tests assert clusters, rules promoted, episodes deleted, decay/deletion and a reduced store size |

Full gate suite: `verify:all`, `typecheck`, `test` (171 files / 1803 tests), `harness:test`, `runtime:test`, `size:budget`, `review:visual` — all exit 0.

## What this does NOT establish

- **E5 is not evaluated.** The acceptance criterion requires all three arms on the **sealed suite** with equal compute. The sealed suite still has `reviewedBy: null` and cannot be frozen; no sealed task was read or scored. The stub runner in the unit test proves the harness machinery, not that forgetting or conditional retrieval helps.
- No accuracy, store-size or retry-loop number is reported as a finding. The report object explicitly says "no claim is made" until a sealed, paired run is scored.
- The gate uses a proxy expected-information-gain estimate from uncertainty and item counts, not a calibrated model. It is deliberately simple and ablatable.
- Consolidation's clustering is keyword-based; label or cluster noise is not measured yet.

## Next

Phase 6 can build the predictive-branching primitive, but the decisive transfer experiment cannot run without: (1) the human sealed review and pilot, and (2) real DSH/Kilo CLI binaries for cross-runtime validation. Any final write-up must list E5 as not evaluated rather than silently dropping it.
