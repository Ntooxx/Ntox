# Phase 2 decision record — ExecutionRuntime contract and adapters

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Parent:** Phase 1 commit `079a392`
**Decision:** Abstraction and adapters delivered; **G1 = no** for a live 2×2 grid. Per the plan, scope is reduced and the limitation is documented. No threshold was loosened.

---

## Delivered

- `src/kernel/runtime-contract.ts` — dependency-free `Task`, `Budget`, `RunHandle`, `RuntimeCapabilities`, `ToolCall`, `ToolCallPolicy`, `EngineStep`, `ExecutionRuntime`. `replay` is optional, as designed.
- `src/kernel/runtime-adapter.ts` — one shared lifecycle-to-event translator used by every adapter. Event shapes and policy decisions are therefore comparable by construction.
- `src/kernel/policy-gate.ts` — the single bridge from the contract to the immutable `PolicyRuntime`. Adapters never execute engine tool calls themselves.
- Adapters in `src/kernel/adapters/`:
  - `ntox-native` — `replay: true`, `liveDriverValidated: true` (validated in Phase 1).
  - `dsh` — `replay: false`, `liveDriverValidated: false`; the existing Cordis plugin now feeds the shared adapter via an optional `runtime` argument instead of duplicating event logic.
  - `kilo` — `replay: false`, `liveDriverValidated: false`; no Kilo code vendored.
- `src/kernel/adapters/kilo-process.ts` — strict newline-delimited JSON stdio bridge. It starts a user-supplied CLI out of process, parses only an allowlisted `EngineStep` shape, and keeps policy and recording in the host.
- `integrations/kilo/` — thin package publishing the contract adapter; `integrations/deepseek-harness/` reuses the same contract.
- `package.json`: `./kernel` export plus `runtime:build` and `runtime:test` scripts.

## Licence gate

`experiments/adaptive-runtime/licence-audit.md` records the audit before adapter implementation: Kilo clients (VS Code, JetBrains, CLI) are MIT; the Gateway/Cloud backend is source-available and unused; all installed `@deepseek-ai/*` packages ship MIT licence files. No external code was vendored. The gate did **not** block writing the adapter; the *availability* gate did.

## Why G1 is "no"

Neither live engine binary exists in this environment:

- DeepSeek: `experiments/harness-proof/toolchain/node_modules/@deepseek-ai/dsh/lib/bin.js` is absent.
- Kilo: no `kilo`/`kilo-code` executable, package, or checkout.

Consequently a real 2×2 model × runtime grid cannot be run. Both adapters declare `liveDriverValidated: false`. Conformance was exercised with synthetic lifecycle steps and with a real child process speaking the stdio protocol — that validates translation, policy and event shapes, **not** compatibility with any real Kilo or DSH build. Reporting otherwise would violate §1.2 and §10. No attempt was made to weaken the security invariants to make an adapter fit.

## Acceptance evidence

| Requirement | Evidence |
|---|---|
| Same task descriptor → comparable event shapes | `src/kernel/runtime-contract.test.ts`: all three adapters produce identical key sets and event-kind sequences |
| No adapter bypasses policy | Same test uses the real `createPolicyToolGate` + `PolicyRuntime`: a forbidden path and a disabled shell command are denied identically on all three adapters (`POLICY_DENIED:` prefix, `success: false`) |
| Capabilities declared honestly | Native declares replay/live validation; DSH and Kilo declare both false; conformance asserts this |
| Kilo out of process, no vendored code | `kilo-process.ts` spawns a configured CLI; test spawns a real child process and verifies malformed/extra child fields are rejected |
| Frontend untouched | No file under `desktop/` or `glyphs/` UI sources changed; visual gate still passes |

Full gate suite: `verify:all`, `typecheck`, `test` (166 files / 1780 tests), `harness:test` (6 files / 12 tests), `runtime:test` (root builds + 3 integration typechecks + 2 DeepSeek tests), `size:budget`, `review:visual` — all exit 0.

## What this does NOT establish

- No claim that Kilo or DSH works, is faster, or transfers a harness. There was no live run.
- No paired result, sealed-suite access, or cross-runtime transfer evidence (E4 remains unrun).
- `replay` on DSH/Kilo is absent by declaration; credit attribution must be marked unavailable on those runtimes in Phase 3.

## Next

Phase 3 can proceed on the **native** runtime only: deterministic credit engine with validity/activation/significance gates and counterfactual attribution via Phase 1 replay. Any later cross-runtime claim requires first supplying real CLI binaries, recording their versions, and re-running conformance with `liveDriverValidated` flipped through a documented, reviewed change.
