# Phase 0 decision record — Baseline, freeze, and measurement integrity

**Date:** 2026-11-27
**Branch:** `adaptive-runtime`
**Baseline commit:** `dcf1cfefdf6add291f5aefe4f5c3c2eb8e21b29e`, tag `baseline-v0`
**Decision:** G0 **pass for tooling**; sealed readiness is conditional on a human review that has not happened yet. No treatment run is authorised.

---

## Deviation from the plan (recorded, not hidden)

The workspace was **not a git repository** when Phase 0 started (`git rev-parse` failed, no `.git`). To satisfy the branch/tag requirement and E10's commit-hash provenance, I ran `git init -b main`, committed every tracked file as a pristine baseline, tagged it `baseline-v0`, pointed `main` at that commit and created `adaptive-runtime` from it. Local git identity was set for this repository only (`adaptive-runtime@local.invalid`); no global config was changed.

`experiments/*` and `*.log` are ignored by the existing `.gitignore`. Two negations were added so this experiment's ledgers and logs are actually committed; no existing ignore rule was loosened for any other path.

---

## E0 — baseline and post-change verification

Both runs were executed by `experiments/adaptive-runtime/baseline/run-baseline.ps1` with `FORCE_COLOR=0`. Logs, exit codes, durations and SHA-256 hashes are in `baseline/manifest.json` (pristine) and `baseline/post-phase0/manifest.json` (after all Phase 0 edits).

| Command | Pristine | After Phase 0 |
|---|---|---|
| `npm run verify:all` | 0 | 0 |
| `npm run typecheck` | 0 | 0 |
| `npm run test` | 0 (162 files / 1760 tests) | 0 (163 files / 1767 tests) |
| `npm run harness:test` | 0 (4 files / 10 tests) | 0 (5 files / 11 tests) |
| `npm run size:budget` | 0 (248 files) | 0 |

The first post-change `verify:all` failed on Prettier for one new test file; it was formatted and the entire five-command suite was re-run from scratch. The failing log was replaced by the passing run; the failure is recorded here rather than suppressed.

The `test.log` stderr contains a PowerShell `NativeCommandError` for `ntox-definitely-not-a-real-command`. This is an existing test that deliberately invokes a missing binary; the suite exits 0 and all tests pass. Not an infra failure.

---

## Functional regression additions

- `src/core/policy-evaluation-arms.test.ts` (7 tests): freezes the policy behaviour an evaluation arm relies on — empty allowlist means *no* restriction (the audit's exact claim), non-empty allowlist denies unlisted tools, `shellPolicy=disabled`, `networkPolicy=disabled`, raw memory denied under `summaries` but reachable under `memoryAccess=full`, and the procedure store unreachable even with matching roots and grants. This is the before-picture for Phase 2's explicit default-deny, not a claim that default-deny already exists.
- `harness/ntox-harness/src/seam-regression.test.ts` (1 test): drives the five lifecycle seams in one flow — `beforeStep` → `afterTool` → `afterTurn` → candidate extraction → harness-side promotion gate — including a rejected promotion and the verified procedure reaching the next prompt.

Existing `src/**/*.test.ts` were not modified.

---

## Visual regression from zero

`scripts/visual-regression.cjs` performs a real pixel diff (canvas decoding inside the existing Playwright browser; no new image dependency). Six baselines are committed under `desktop/baselines/`: three desktop chat viewports (1500×960, 1280×800, 760×640) and three glyph viewports (1440×1000, 760×800, 390×844). `npm run review:visual` runs both suites in verify mode; `--capture` only creates missing baselines and never overwrites.

Three sources of nondeterminism were found and removed rather than hidden:

1. The desktop smoke script was already broken: the workflow composer is a closed `<details>`, and nav selectors matched both the console container and the nav button. Fixed in the script only; no frontend file changed.
2. The chat view renders a live `HH:MM` clock. The fixture now freezes `Date` at `2026-01-01T12:00:00Z`, and gated screenshots use `animations: 'disabled', caret: 'hide'`.
3. The glyph canvas retains a run-dependent animation clock. Gated screenshots come from a fresh reduced-motion page at `time=0`. Scratch screenshots now go to ignored `.ntox-glyph-smoke/` so verification never rewrites committed previews.

The gate treats a one-step 8-bit channel difference (±1 LSB) as rasteriser noise but still logs the raw differing-pixel count; anything larger fails. Acceptance check: four consecutive no-change verify runs (two per suite) produced all matches, with 0–5 raw differing pixels and 0 material differences.

---

## Dead reference quarantine

`scripts/experiments/phase2-run.ts` imported the non-existent `src/arena/*`. It was renamed to `phase2-run.ts.quarantined` (kept as evidence per E11), `phase2-driver.mjs` now exits 2 with an explicit message, and `scripts/experiments/QUARANTINE.md` records the reason and re-admission conditions. No experiment result cites it.

---

## Sealed suite and pre-registration

- `experiments/adaptive-runtime/selection/suite.json`: eight public tasks (`sel-01`…`sel-08`), safe for diagnosis and proposals.
- External sealed store (outside the workspace, so agent read roots cannot reach it): `C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed/` holding `suite.json` (`seal-01`…`seal-08`) and `verify.mjs`. Expected answers are recomputed by the verifier from inputs; none are stored in the suite. Hashes, provenance and limitations are documented in `sealed/README.md`.
- `sealed/score.mjs` enforces the protocol mechanically: human `reviewedBy` required, token hash required, hash pins verified at score time, one freeze, one score, append-only access log. Two refusal paths were exercised and logged (missing decisions file, unreviewed suite).
- Verifier smoke test: 8/8 selection tasks passed with independently computed answers, 0 infra failures. The sealed suite itself has **not** been scored; that is the first treatment run.
- `experiments/adaptive-runtime/preregistration-v1.md` fixes E0/E1/E2 arms, seeds, sample sizes, metrics and stopping rules before any treatment. Its hash is the decisions pin used by `freeze`.

---

## Acceptance and gates

| Requirement | Status |
|---|---|
| All baseline commands pass | Yes, pristine and post-change |
| Visual regression stable on no-change rerun | Yes, four consecutive verify runs |
| Sealed suite verifier provenance documented | Yes, in `sealed/README.md` |
| Pre-registration committed before any treatment run | Yes, in this Phase 0 commit |
| Sealed suite deterministic enough for paired comparison | Verifier smoke passed on the public analogue; **sealed pilot still open** |
| Human review of sealed tasks (`reviewedBy`) | **Open** — freeze refuses until closed |

**G0:** pass for tooling and measurement integrity. This is **not** permission to start a treatment run: the human review and sealed pilot must close first, and the freeze hash must be recorded in a fresh commit. If the sealed pilot shows infra failures above the pre-registered threshold, stop and fix the harness before Phase 1 (the plan's kill criterion).
