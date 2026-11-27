# G1 live 2×2 model × runtime grid — corrected run

**Run ID:** `g1-grid-v14-2026-11-27T14-13-24-482Z`
**Date:** 2026-11-27
**Commit:** `86576a81349e31d1ac8f05ae63c95054954f03f8` is the pre-run commit used in `g1-report.json` at execution time. The DSH fix, corrected harness and all artifacts are committed in `f30969f46e0fe3eac8892162e8cf4639fdfeb48d`; no threshold was changed, and the only post-run source correction was the paired-sign convention recorded in `final-report.md` §9.
**Pre-registration:** `preregistration-v14-g1-grid-corrected.md` (written before any v14 call)
**Status:** **Executed and valid.** All 32 trials scored, 0 infrastructure failures. Both paired comparisons are **null** at |z| ≥ 1.96. No capability or transfer claim.

---

## 1. What changed to make a second runtime available

The DSH adapter injected a user message with `source.kind = "plugin"`. Session format v4 rejects that retired catch-all kind (`format v4 message requires a producer-owned source kind`). The adapter now declares its own producer kind through DSH's `MessageSourceMap` merge extension:

- `COGNITION_SOURCE_KIND = "ntox-cognition"` in `integrations/deepseek-harness/src/index.ts`
- injected source: `{ kind: "ntox-cognition", form: "snapshot", sections: [...] }`
- `latestUserText` skips messages of that kind instead of the old `plugin` wrapper
- `package.json` declares `"engines.dsh": "^0.1.0-rc.6 || ^0.2.2-rc.5"` — the two runtime lines actually built against and tested, replacing a peer range that made DSH 0.2.2-rc.5 refuse to load the plugin

**Local conformance (zero API spend):** with a streaming OpenAI-compatible stub and the real DSH CLI 0.2.2-rc.5, the baseline recall answer was `unknown` and the NTOX-arm recall answer was `orion-lighthouse`; the NTOX arm's provider request contained the injected episode. Memory injection therefore survives v4 admission.

## 2. Design

| Item | Value |
|---|---|
| Models | `openai/gpt-4o-mini`, `deepseek/deepseek-chat` |
| Runtimes | `native` (direct OpenRouter + local cognitive context) and `dsh` (real CLI 0.2.2-rc.5 + `ntox-cognition` plugin) |
| Tasks | 8 public `selection/suite.json` tasks; **sealed suite never accessed** |
| Cells | 2 × 2 = 4; 8 trials per cell; 32 scored trials |
| Sampling | seed 11, temperature 0.2, `max_tokens` 256, one attempt |
| Isolation | `NTOX_DIR` set before module import, fresh per arm/trial |
| Verifier | Same `adaptive-runtime-sealed/verify.mjs` with the public suite; fresh temp cwd and answer artifact per trial |
| Answer channel | native: model text (fence stripped); dsh: workspace `answer.txt`/`answer.json` where written, stdout fallback otherwise |

### Validity gates (checked before scoring)

| Gate | Criterion | Outcome |
|---|---|---|
| V1 | DSH preflight exits 0, plugin loads, producer-owned source kind admitted | Pass — both models exited 0 with non-empty answers (`preflight.json`) |
| V2 | Non-empty answer for every scored trial | Pass — 32/32 trials produced a non-empty answer; 16/16 native model-text, 12/16 DSH artifacts and 4/16 declared stdout fallbacks |
| V3 | Verifier exit codes only 0 or 1 | Pass — all 32 codes are 0 or 1; 0 verifier errors |

## 3. Results

### Absolute rates

| Runtime | Model | Passed / trials | Pass rate | Infra failures |
|---|---|---:|---:|---:|
| native | gpt-4o-mini | 3/8 | 0.375 | 0 |
| dsh | gpt-4o-mini | 4/8 | 0.500 | 0 |
| native | deepseek-chat | 4/8 | 0.500 | 0 |
| dsh | deepseek-chat | 6/8 | 0.750 | 0 |

### Paired comparisons (native − dsh)

| Model | Paired tasks | Mean difference (native − dsh) | Paired z | 95% CI | Threshold |
|---|---:|---:|---:|---|---|
| gpt-4o-mini | 8 | −0.125 | −0.5517 | [−0.500, 0.250] | not cleared |
| deepseek-chat | 8 | −0.250 | −1.5275 | [−0.625, 0] | not cleared |

**Sign convention:** `pairedDifferences(baseline, treatment)` returns `treatment − baseline`, so the runner passes `(dsh, native)` to report `native − dsh`. An earlier draft of this report and the `g1-report.json` it produced labelled the exact negatives as `native − dsh`; both were corrected after the delegated review detected the inversion. The absolute rates above are unchanged.

Both CIs include 0; neither |z| reaches 1.96. The largest observed |z| in this grid is 1.5275. The direction is **negative for both models** (DSH passed more tasks in the observed pairs), but it is not significant and is not replicated across seeds or attempts.

### Answer provenance

- native: 16/16 model-text answers.
- dsh: 11 `answer.txt`, 1 `answer.json`, 4 stdout fallbacks (cases where the agent did not write the requested artifact). The verifier and suite were identical across channels.

## 4. Cost

- **Native arm:** 16 provider-reported calls, 2,880 total tokens, **USD 0.0008925949**.
- **DSH arm:** the headless CLI does not expose per-call token or cost data, so **no DSH cost figure is claimed**. Provider billing still applies to those calls. No aggregate USD total is asserted for the grid; only the measured native portion is reported.
- Pre-registration, conformance proof, pre-flights and two invalid runs are logged separately. The only measured USD figure for this grid is the native-arm amount above; DSH-side spend is not exposed by the CLI and is not included in any total. No aggregate grid spend is asserted.

## 5. Null-result section

No runtime effect was detected at the pre-registered threshold. The two cells differ in absolute pass rate, but paired analysis — the only analysis the plan permits for a claim — is null on both named models. A gain must replicate across two models *and* two runtimes before it is called runtime-invariant; no gain exists to replicate. **No capability claim, no "transfers across runtimes" claim, and no generalisation beyond these two models and these two runtimes follows from this run.**

## 6. Invalid runs disclosed, not cited

- `g1-grid-2026-11-27T14-05-00-569Z`: aborted in pre-flight on a transient DSH exit 1; no report written. Invalid, unscored.
- `g1-grid-2026-11-27T14-06-43-553Z`: completed 32 trials but took only the last stdout line as the DSH answer (breaking multi-line tasks) and captured the real `~/.ntox` store for the native arm because `NTOX_DIR` was set after import. Its apparent native-minus-dsh differences are **harness artifacts**, not evidence. Invalid, unscored. Ledger retained.
- Aborted preflight-only runs `g1-grid-2026-11-27T14-03-23-665Z-preflight`, `g1-grid-2026-11-27T14-04-40-696Z-preflight` and `g1-grid-v14-2026-11-27T14-12-58-465Z-preflight` produced wiring checks only, no scored trials, and are not cited as evidence. (The first two are superseded by the third, which validated the corrected channel.)

## 7. Limitations

- One attempt and one seed; eight public tasks. No sealed test was frozen or scored.
- The answer **channel** differs by runtime (tools let DSH write artifacts; native returns text). Verifier and tasks are identical, but channel equivalence is not established.
- Four DSH trials fell back to stdout; task-level answer-source is recorded in `trials.jsonl`.
- DSH-side token/cost data is unavailable from the CLI.
- Kilo remains excluded: its adapter's private NDJSON protocol is not implemented by any published Kilo CLI. G1 needs ≥2 runtimes, which native + DSH supply; no Kilo claim is made.

## 8. Gate interpretation

- **G1 — Live 2×2 grid across ≥2 runtimes: mechanics satisfied** by this run (native + real DSH, paired stats, CIs, cost disclosure, null-result section).
- **E4 — cross-runtime sealed transfer: still unrun.** There is no candidate with a measured gain to seal, and no sealed test was accessed. G4 (replication) is not evaluated.
- All seven verification gates plus `runtime:test` passed after the source changes: 173 test files / 1808 tests, 14/14 `verify:all` checks, adapter typecheck/test/build and Kilo typecheck/build.

## 9. Audit

Artifacts: `preflight.json`, `trials.jsonl`, `cost-ledger.jsonl`, `g1-report.json`, and per-trial `dsh-raw-*.txt` in this directory. Every trial carries task id, model, runtime, verifier exit code, answer source and attempt count. A delegated senior-engineering review is requested before this report is treated as citable evidence.
