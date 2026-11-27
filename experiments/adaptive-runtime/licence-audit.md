# Phase 2 licence audit — Kilo and DeepSeek adapters

**Date:** 2026-11-27
**Scope:** decide whether a Kilo adapter may be written, and under what constraints. This audit concerns *code licences and distribution implications*, not performance claims (E8: literature numbers remain unverified).

## Kilo

| Component | Licence / availability (checked 2026-11-27) | Implication for NTOX |
|---|---|---|
| VS Code extension, JetBrains plugin, CLI | MIT (official `kilo.ai/open` matrix and `Kilo-Org/kilocode` repository licence) | May be run as a separate process. **No code is vendored.** |
| Kilo CLI provenance | Described by Kilo as a fork of OpenCode, enhanced for the Kilo platform | Relevant only if we ever bundled a binary. We do not. |
| Gateway / Cloud backend | Source-available under a repository licence; abuse-protection code excluded | Not used. No hosted service dependency is introduced. |
| Local availability | No `kilo`/`kilo-code` executable, no Kilo package in `node_modules`, no Kilo checkout in the workspace | A live driver run is **impossible in this environment**; see decision below. |

**Sources:** `https://kilo.ai/open` (component/licence matrix), `https://github.com/Kilo-Org/kilocode/blob/main/LICENSE` (MIT), GitHub repository metadata. These are primary sources for licence status but must be re-checked before any redistribution of a Kilo binary.

## DeepSeek Harness

Every installed `@deepseek-ai/*` package (`cordis`, `cosmokit`, `schemastery`, `dsh-agent`, `dsh-llm`, `dsh-session`, `dsh-tools`, and the other `dsh-*` packages) ships a `LICENSE` file reading **MIT License**. The NTOX plugin package in `integrations/deepseek-harness/` is our own MIT-compatible code and depends on these as peer/dev dependencies. No vendored DeepSeek source was added in Phase 2.

## Distribution implications

- `integrations/kilo/` contains only a thin package that re-exports contract implementations from `ntox/kernel`. It contains **no Kilo source and no Kilo binary**.
- The Kilo bridge starts a user-supplied CLI (`KILO_CLI_PATH`) out of process over newline-delimited JSON on stdio. The CLI is a runtime dependency chosen by the operator, not a bundled artifact. No derivative-work or attribution obligation is created by mere inter-process invocation.
- No external code was vendored before this audit; the audit precedes adapter implementation as required.

## Decision

**Kilo adapter: implemented as an out-of-process stdio adapter, with honest capability declarations.** The licence gate does not block it. The *availability* gate does: no live Kilo CLI exists here, so the adapter declares `replay: false` and `liveDriverValidated: false`. Conformance testing uses a synthetic process that speaks the same stdio protocol; it validates translation and policy enforcement, **not** compatibility with any real Kilo build. No claim about Kilo performance or "feels faster" is permitted (§10 of the plan).

If a real Kilo CLI is supplied later, re-run the conformance suite with `KILO_CLI_PATH` set, record the CLI version and licence, and only then flip `liveDriverValidated`.

## Open / unresolved

- Live Kilo CLI validation: not performed (binary absent).
- DeepSeek `dsh` CLI toolchain: absent (`experiments/harness-proof/toolchain/.../bin.js` does not exist), so DSH also declares `liveDriverValidated: false`. Existing wrap-and-compare scripts remain the place for live validation and are unchanged.
- Redistribution of any third-party binary: out of scope; none is bundled.
