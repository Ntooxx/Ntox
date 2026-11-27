# Pre-registration v10 — E3/E8 gate mechanics exercise

**Status:** registered 2026-11-27 **before** any run artifact is written. No API calls, no sealed access, no threshold change, no promotion.
**Code commit:** `d78662e21a7acb961c43900ef76ca32103673e13`.
**Purpose:** evaluate the *mechanics* of G2/G3/G4 with a neutral candidate. This is not an E3 treatment and produces no capability or gain claim.

## 1. Two tracks

### Track A — real-data rejection test (G2)

A neutral candidate patch (a comment appended to `prompt.txt`) is evaluated using **real paired trials** already produced by v5 and v9:

| Source | Cells used |
|---|---|
| `paired-sealed-2026-11-27T11-18-23-675Z` | deepseek-chat and lingsante, `kernel-only` vs `cognitive`, 8 tasks each |
| `e7-branching-v9-2026-11-27T12-42-08-962Z` | deepseek-chat and gpt-4o-mini, K=1 vs K=3, 8 tasks each |

Mapping: baseline arm = `kernel-only` / `K=1`; treatment arm = `cognitive` / `K=3`; score = 1 for pass, 0 for fail. Failure tasks are those **failed by the baseline** in that source; retained tasks are those passed by the baseline. `beaconFired` is **false for every treatment trial** because none of these real runs had a credited activation beacon. `mode = selection`, `sealedChecked = false`; no sealed report is supplied. Environment checks are set true because the full gate suite passed for all cited runs.

**Prediction:** `evaluateCredit` rejects each case at the activation gate with reason "mechanism beacon never fired". This verifies that a raw mean difference is not credited. No new API call is made.

### Track B — synthetic pipeline mechanics (G3/G4 machinery only)

A clearly synthetic credit verdict is generated with:
- four failure tasks (baseline 0 → treatment 1) and four retained tasks (1 → 1);
- `beaconFired = true` on every treatment trial;
- `mode = final` with a sealed-like object whose `freezeId` is `synthetic-pipeline-not-a-real-freeze` and whose hashes are the literal string `synthetic`;
- a neutral candidate that appends `<!-- neutral gate-mechanics marker -->` to `prompt.txt`;
- a temporary genome root and temporary signing keys, with `gitEnabled = false`.

**Prediction:** all credit gates pass, the candidate is signed and written, `runEvolution` reports `accepted`, and `rollback` restores its four mutable files byte-identically.

**This track is synthetic.** It verifies signature verification, candidate ledger, archive and rollback mechanics. It is **not** a real sealed result, **not** a promotion, and **not** evidence that harness evolution improves anything. The real `experiments/adaptive-runtime/genome/active/` and the repository branch are untouched.

## 2. Binding rules

| Item | Value |
|---|---|
| API spend | None. All trials are read from existing result artifacts or generated synthetically |
| Sealed access | None. No `score.mjs` invocation and no reading of sealed task content |
| Thresholds | `DEFAULT_THRESHOLDS` unchanged (lambda 0.1, delta 0.05, z 1.96, minTasks 5) |
| Git | `gitEnabled = false`; no branch, tag or commit created by the runner |
| Promotion | None. No candidate is copied into the real active genome |
| Output | `gate-mechanics-report.json`, `run-report.md` in a new result directory |

## 3. Decision rules

- Track A: accepted credit for any real-data case is a **finding against the engine** and blocks any claim of G2 pass; rejection is the expected pass.
- Track B: any failure of signing, verification, candidate write or byte-identical rollback is a finding against the pipeline; success establishes mechanics only.
- Neither track changes E3's status to "gain evaluated"; E3 remains about a real evolved candidate with a real effect.
- G2 becomes "mechanically evaluated on real trial data". G3/G4 mechanics become "exercised synthetically"; G3/G4 as real claims remain unevaluated.

## 4. Limitations

- Track A cannot exercise significance or Two-Gate rejection because real runs have no activation beacons; doing so would require fabricating a beacon.
- Track B uses synthetic trials and a synthetic sealed-like object; it cannot support any factual claim about sealed performance.
- The neutral candidate is deliberately inert; no improvement is expected or claimed.
- Review is agent-performed under explicit operator delegation, not independent human review.
