# Phase 4 decision record — Harness genome and gated self-evolution

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Parent:** Phase 3 commit `51574ca`
**Decision:** Genome and evolution machinery implemented and unit-accepted. **No live evolution run has occurred and no harness patch has been promoted.** G3 is not evaluated until an E3 run passes G2, which remains blocked by the human sealed review. No threshold was lowered.

---

## Delivered (all harness-side, private key never enters agent runtime)

- `harness/ntox-harness/src/genome.ts` — the mutable surface is a strict allowlist of four files under `experiments/adaptive-runtime/genome/active/`: `prompt.txt`, `memory-policy.json`, `runtime-hooks.json`, `config.json`. Frozen areas (kernel, evaluator, policy, authority, bridge, sealed store, `desktop/**`, `glyphs/**`) are structurally unreachable. Attempted targets outside the allowlist raise an error and are logged as invariant violations.
- Versioned candidates: content hash = SHA-256 of canonical file tree; each candidate gets `candidates/<id>/files/` plus a `ledger.json` recording parent, `where`, `why`, touched files, activation spec, gates, cost and creation time. `commitCandidate()` creates a per-candidate git branch and records the commit when `gitEnabled` is set (off by default; never used in tests).
- `genome-authority.ts` — reuses the Ed25519 keypair created for procedure promotion. Signs canonical `GenomeEvidence` bound to candidate id, parent, content hash, verdict, gates and sealed freeze id; verification uses only the public key.
- `evolution.ts` — diagnose → propose → measure → decide loop:
  - `diagnose()` reads failure traces from the Phase 1 event log and assigns `(where × why)` labels (missing-context, policy-boundary, latency, verification, review-gap).
  - `Proposer` is advisory only; `templateProposer()` offers up to three minimal env-gated patches. Deterministic code — never the model — measures and decides.
  - Pathology-keyed MAP-Elites archive: one gated elite per cell, with cross-cell recombination of two elites. Labels never participate in credit.
  - Stagnation diagnosis distinguishes "reachability exhausted" (all proposed cells already archived without improvement) from "validation insufficient" (rejections recorded), and stops rather than retrying endlessly.
  - Fixed round budget; if nothing passes, the report is `null` and explicitly says thresholds were not lowered.
- Git-tracked baseline tree committed under `experiments/adaptive-runtime/genome/`. Baseline content hash: `e1697aa10faca8ac4b6e255d3178629737cd6039ed114c18a41eec707108a67a`.

## Acceptance evidence (unit level)

| Requirement | Evidence |
|---|---|
| Every accepted patch has signed evidence | `genome-authority.test.ts` sign/verify + tamper rejection; `evolution.test.ts` asserts every accepted entry carries a signature and 64-hex evidence hash |
| Fired beacon, paired significance, sealed result | Evolution refuses an adopted verdict lacking a sealed report or with `sealedChecked === false`; credited verdict comes from the Phase 3 engine |
| Rollback restores byte-identical vanilla | `genome.test.ts` writes a candidate, rolls it back into `active/`, and compares every byte |
| No patch touched kernel or frontend | `assertMutableTarget` rejects `src/kernel/verifier.ts`, `desktop/*`, `glyphs/*` and parent-path escapes; `evolution.test.ts` verifies a forbidden proposal is rejected, logged, and never applied |
| All attempts recorded including rejects | Every round records rejected candidate ids and reasons; invariant violations append to `genome/invariant-violations.jsonl` |
| Fixed rounds and null outcome | Tests run fixed budgets; the null report states "thresholds were not lowered" |
| Proposals are advisory | Test asserts the proposer was called but the evaluator's rejection wins |

Full gate suite: `verify:all`, `typecheck`, `test` (169 files / 1795 tests), `harness:test` (9 files / 22 tests), `runtime:test`, `size:budget`, `review:visual` — all exit 0.

## What this does NOT establish

- No candidate has been promoted in a real run. G3 ("did any candidate clear Two-Gate + sealed test?") is unevaluated.
- No LLM was used to propose patches. `Proposer` is an interface with a deterministic template implementation; calling it an LLM-driven loop would be false.
- No performance or self-improvement claim. The system only accepts a candidate when the Phase 3 engine credits it and the sealed result exists.
- Git branch creation is provided but disabled by default; no experiment branch was created during Phase 4.

## Next

The programme is now blocked on the human sealed-suite review (`reviewedBy`) and the sealed determinism pilot. Once those are closed, an E3 treatment run can supply real verdicts to the evolution loop, G2/G3 can be evaluated, and only then may a signed patch be promoted.
