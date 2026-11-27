# Runtime availability check — DSH and Kilo

**Date:** 2026-11-27
**Scope:** determine whether a second real execution runtime can be obtained for G1. This is an availability and conformance check, **not** a cross-runtime experiment. No API spend, no repository source changes.

## Method

1. Checked `PATH` for `dsh`, `kilo`, `deepseek-harness`.
2. Queried npm registry metadata for candidate packages.
3. Installed `@deepseek-ai/dsh@0.2.2-rc.5` into a **temporary directory outside the repo** and smoke-tested its CLI.
4. Attempted the DSH conformance proof with the real CLI and a local streaming OpenAI-compatible stub provider (no external model calls).
5. Inspected the Kilo adapter's process contract in `src/kernel/adapters/kilo-process.ts` and compared it with the published Kilo CLI.

## Findings

| Item | Result |
|---|---|
| `dsh` / `kilo` on PATH | Neither is installed |
| Bundled DSH libraries | `@deepseek-ai/dsh-*` `0.1.0-rc.6` exist under `integrations/deepseek-harness/node_modules`; none has a `bin` except the Cordis framework |
| DSH CLI on npm | `@deepseek-ai/dsh@0.2.2-rc.5` publishes `bin.dsh = lib/bin.js`; Node `v26.13.1` satisfies its `>=24.9.0` engine requirement |
| DSH CLI smoke test | Install succeeded (670 packages); `dsh --version` → `0.2.2-rc.5`, exit 0 |
| DSH plugin load | With the real CLI, `--dump-config` includes `ntox-cognition`; an instrumented wrapper confirmed `apply` ran and registered `agent/pre-step`, `tools/result`, `session/event` |
| DSH conformance (initial, 2026-11-27) | **Failed.** The injected message used `source.kind = "plugin"`; v4 rejects it: `format v4 message requires a producer-owned source kind` |
| DSH conformance (after fix, 2026-11-27) | **Passes.** The adapter now declares a producer-owned `ntox-cognition` kind and an `engines.dsh` range covering rc.6 and 0.2.2-rc.5. With the real CLI and a streaming stub, baseline recall answered `unknown` and the NTOX arm answered `orion-lighthouse`; the injected episode appeared in the provider request. Zero API spend for this proof |
| Kilo CLI on npm | `@kilocode/cli@7.8.40` publishes `bin.kilo`. `kilo`, `@kilo-ai/kilo`, `kilo-code` and `@kilo/code` are unrelated or return 404 |
| Kilo adapter contract | `startKiloProcess` spawns `command args taskId`, writes one JSON line to stdin and parses a custom newline-delimited JSON lifecycle protocol on stdout. The published Kilo CLI does not implement that protocol, and no bridge exists. `KILO_CLI_PATH` remains unset |

## Decision

**DSH is no longer blocking; Kilo still is.** The earlier wording "no DSH or Kilo CLI binary existed" was true of the environment at the time but is now too strong: real CLIs are obtainable from npm for both. The specific blockers were:

1. **DSH — resolved.** The adapter now uses a producer-owned `ntox-cognition` source kind under session format v4 and declares an `engines.dsh` range covering both runtime lines. Conformance with the real CLI and a local stub passes, and a live 2×2 model × runtime grid has been executed on native + DSH (`g1-grid-v14-2026-11-27T14-13-24-482Z`). G1's grid mechanic is therefore satisfied.
2. **Kilo — unchanged.** The adapter defines a private stdio protocol that no published Kilo CLI implements. Installing Kilo would not make the adapter drive Kilo; a bridge would have to be written, and the observed behaviour would then come from our bridge rather than from Kilo. Kilo remains excluded and is not claimed as validated.

Installing a CLI is not itself evidence of a cross-runtime result. Conformance against a stub provider validates wiring only, not model behaviour; the live grid supplies absolute rates, paired statistics and CIs but still supports no transfer claim (E4 remains unrun).

## Conditions to close G1 — status

1. **Done.** Adapt the DSH plugin's injected message to a producer-owned v4 source kind, rerun the local conformance proof, and run a paired real-runtime test. Evidence: this document's conformance rows and `results/g1-grid-v14-2026-11-27T14-13-24-482Z/`.
2. **Open (Kilo excluded).** Either obtain a Kilo-compatible CLI implementing the documented NDJSON lifecycle protocol, or replace the Kilo adapter with a genuine integration whose events originate in Kilo itself. Not required for G1 once DSH supplies the second runtime, but still required before any Kilo claim.
3. **Done for G1; not for E4.** The 2×2 grid was run with paired per-task statistics, absolute rates, CIs, cost disclosure and a null-result section. It supports no transfer claim: E4 still needs a real candidate with a measured gain and a sealed test, neither of which exists.

## Audit notes

- All artifacts from the install and conformance attempts live under `C:/Users/anton/AppData/Local/Temp/opencode/dsh-availability-check/`, outside the repository.
- The gitignored `experiments/harness-proof/local/` directory was created by the repo's original proof script; it contains no tracked files.
- No API calls were made and no threshold was changed.
- The post-check gate run passed six of seven commands on the first attempt; `review:visual` timed out once in `glyphs/review.cjs` (30 s `waitForFunction`) and passed on an immediate rerun. No frontend source was changed, so this is recorded as a flaky gate rather than a regression.
