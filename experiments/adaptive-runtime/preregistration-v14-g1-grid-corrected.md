# Pre-registration v14 — G1 live 2×2 grid, corrected answer channel

**Date:** 2026-11-27
**Supersedes:** `preregistration-v13-g1-grid.md` (its first full run is **invalid and unscored** — see §5)
**Gate:** G1 — "Live 2×2 grid across ≥2 runtimes"
**Status:** Written before any live model call in this run. No threshold changed.

---

## 1. Why v13 was invalidated

The v13 full run (`g1-grid-2026-11-27T14-06-43-553Z`) completed 32 trials but violated its own V2 validity gate:

- The DSH answer was taken as the **last stdout line**. Multi-line task kinds (`regex-lines`, `topo-order`, `interval-merge`) were therefore truncated, and DSH's coding-agent system prompt often replied "written to `answer.txt`" instead of the value.
- The native arm's `NTOX_DIR` was set *after* the cognition modules were imported, so it captured the real `~/.ntox` store (82 episodes, dimension-mismatch warning) instead of an isolated temp store.

A diagnostic call on `sel-04` showed the reliable channel: DSH writes `answer.txt` in its workspace with exactly the expected lines (`abc-123 / xyz-007 / bar-456 / qqq-000`). The observed native-minus-dsh differences in v13 are **harness artifacts** and are **not reported as evidence**. Its cost ledger is retained.

## 2. Corrected design (fixed before any v14 call)

| Item | Value |
|---|---|
| Models | `openai/gpt-4o-mini`, `deepseek/deepseek-chat` |
| Runtimes | `native` (direct OpenRouter + local cognitive context) and `dsh` (real DSH CLI 0.2.2-rc.5 with `ntox-cognition` plugin carrying the same default cognitive layer) |
| Tasks | All 8 public `selection/suite.json` tasks; **no sealed access** |
| Trials | 8 per cell; 2 models × 2 runtimes × 8 = 32 |
| Sampling | seed 11, temperature 0.2, `max_tokens` 256, one attempt |
| **Isolation** | `NTOX_DIR` set **before** any dynamic import, to a fresh temp dir for the native arm and a fresh per-trial dir for each DSH arm |
| **Answer channel** | `native`: model text, code-fence stripped. `dsh`: the workspace artifact the task asks for (`answer.json` for `canonical-json`, else `answer.txt`) read from a **unique workspace per trial**; stdout is a declared fallback only if the artifact is absent |
| Verifier | Identical `adaptive-runtime-sealed/verify.mjs`, public suite path, fresh temp cwd; exit 0 = pass, 1 = fail, 2 = verifier error |
| Retries | Up to 3 DSH attempts per trial on nonzero exit or empty answer; fresh home/workspace per attempt; retries logged |

The answer **channel** differs by runtime (text vs workspace artifact) because native has no tools; the **verifier and task suite are identical**. This is a declared limitation: the grid tests gate mechanics and comparability, not equivalence of output channels.

## 3. Metrics, threshold, stopping

- Absolute pass rate per cell; infra failures counted and disclosed.
- Per-task paired `native − dsh` difference per model, paired z and 95% bootstrap CI (seed 1337, 2000 iterations) via shipped `src/evaluation/stats.ts`.
- Threshold |z| ≥ 1.96 as before. A CI including 0 is null; a CI excluding 0 is reported with direction and with the channel-difference caveat — never as a runtime property without replication.
- No early stopping. No sealed score. No capability or transfer claim.

## 4. Pre-flight and validity gates

Pre-flight (not scored): one DSH run per model, must exit 0, load the plugin, and produce a non-empty artifact or answer. V1 (plugin admitted), V2 (non-empty answer for every trial), V3 (verifier codes only 0/1) are checked before scoring. Any failure → invalid and unscored with full ledger retained.

## 5. Disclosure of invalid runs

- `g1-grid-2026-11-27T14-05-00-569Z`: aborted in pre-flight on a transient DSH exit 1; no report written. Invalid, unscored.
- `g1-grid-2026-11-27T14-06-43-553Z`: completed but violated V2 and store isolation as described in §1. Invalid, unscored, not cited as evidence.

## 6. Audit

Run artifacts under `experiments/adaptive-runtime/results/<run-id>/`: preflight, trials, cost ledger, raw DSH answers, report. Every number carries commit, model ids, DSH version, suite hash and verifier path. A senior-engineering review is requested before citation.
