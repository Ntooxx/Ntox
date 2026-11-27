# Phase 1 decision record — Durable event log

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Parent:** Phase 0 commit `fc68fa7` (baseline `dcf1cfe`)
**Decision:** Phase 1 complete. Proceed to Phase 2; G1 is not evaluated until the runtime grid exists.

---

## Delivered

- `src/kernel/execution-event.ts` — the single `ExecutionEvent` schema: `{ runId, turnId, stepIndex, kind, payload, policyDecision, modelCallIds, attribution, recordedAt, prevHash, hash }`. JSON-only, no runtime imports, so a trace can be read without loading agent code.
- `src/kernel/event-log.ts` — append-only, hash-chained store. `createEventLogWriter()` exposes **only** `append`; `createEventLogReader()` exposes `verify()`, `events(fromStep)` and `replay(fromStep)`. A companion head record pins count and final hash, so truncation is detected even when the remaining chain is valid.
- `src/cognition/layer.ts` and `harness/ntox-harness/src/bridge.ts` import and re-export the schema; both now emit the same events. `src/cognition/event-recording.ts` keeps recording best-effort so a measurement failure cannot break a host turn.
- `src/core/paths.ts`, `src/core/config.ts`, `src/core/policy.ts` — `NTOX_DIR/events` is a protected harness-authority-only store, denied for every agent tool operation with no profile grant, like the procedure store.
- `src/core/agent.ts` — the native runtime constructs a writer by default (overridable via `AgentConfig.eventLog` for isolated tests).

## Attribution

Each event carries `EventAttribution`: memory IDs, procedure IDs, prediction IDs (caller-supplied), policy decision event indices, active context sections, and consumed `afterTool` step indices. The layer derives what it can from its own diagnostics and learning result; callers supply the rest through optional fields on the three lifecycle inputs. `beforeStep` records the sections actually injected; `afterTurn` records the memory/pattern IDs created.

## Replay semantics

`replay(fromStep)` verifies the whole chain **before** yielding anything, then yields recorded events verbatim. It never calls a tool, never re-executes side effects, and never appends. That is the honest meaning of replay here: deterministic recorded-trace replay for NTOX-native, not counterfactual re-execution. Counterfactual attribution remains Phase 3 work and will be marked unavailable on runtimes that cannot supply it.

## Acceptance evidence

| Requirement | Evidence |
|---|---|
| Append order and hash chain | `src/kernel/event-log.test.ts`: sequential `stepIndex`, linked `prevHash`, `verify().ok` |
| Byte-identical replay from `fromStep` | `event-log.test.ts` and `bridge-events.test.ts`: yielded events deep-equal `events(fromStep)`; log bytes unchanged after replay |
| No side effects on replay | `native-run-replay.test.ts` drives a real `Agent` turn, then replays; no tool invocation path exists in `replay`; log count unchanged |
| Tamper / truncation detection | `event-log.test.ts`: payload edit → `hash mismatch`; tail deletion → `head does not match log tail`; reader refuses to serve events |
| Immutable to agent role | `src/core/policy-evaluation-arms.test.ts`: read of `EVENTS_DIR` denied even with `memoryAccess=full` and matching roots |
| Both seams emit the schema | `event-log.test.ts` (native layer) and `bridge-events.test.ts` (harness bridge) |

Full gate suite after all edits: `verify:all`, `typecheck`, `test` (165 files / 1776 tests), `harness:test` (6 files / 12 tests), `size:budget`, `review:visual` — all exit 0. `src/cognition/layer.ts` crossed the 600-line budget during implementation; the recording helper was extracted to `event-recording.ts` rather than raising the budget.

## What this does NOT establish

- No claim that the log improves task performance. It is instrumentation, not a treatment.
- No counterfactual credit, activation beacon or paired significance test — Phase 3.
- No cross-runtime replay: `replay` is optional in the Phase 2 contract, and non-native runtimes will be reported as trace-only.
- `recordedAt` is assigned at append time. It is preserved verbatim on replay, so byte-identical replay does not imply wall-clock reproducibility across live runs.

## Next

Phase 2: define `ExecutionRuntime`/`RuntimeCapabilities`/`Task`/`Budget`/`RunHandle`, conform the DeepSeek adapter, and licence-audit Kilo before any adapter code. No sealed-suite access is needed for this phase.
