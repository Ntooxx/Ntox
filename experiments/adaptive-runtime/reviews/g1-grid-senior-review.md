# Senior-engineering review — G1 live 2×2 grid (v14)

**Reviewer:** delegated senior-engineering reviewer
**Date:** 2026-11-27
**Scope:** `g1-decision.md`, `run-report.md` / `g1-report.json` for `g1-grid-v14-2026-11-27T14-13-24-482Z`, `preregistration-v14-g1-grid-corrected.md`, `runtime-availability-check.md`, `final-report.md` §§1–7, DSH adapter `src/index.ts` + `package.json`; binding rules `road-to-adaptive-runtime.md` §1.
**No files were edited by this review.**

## Final verdict after corrections (2026-11-27 re-check)

**CLOSED — APPROVE.** All conditions met: `f30969f` (DSH fix + G1 artifacts) and `2d5f10b` (provenance metadata); tree clean, `sourceCommit` = `f30969f46e0fe3eac8892162e8cf4639fdfeb48d` recorded in all four artifacts, §9 and the E1/E2 register rows corrected, lingsante rationale qualified.

**Verdict: APPROVE WITH CONDITIONS.** The original findings 1, 3, 5, 6, 7, 8 and 9 are substantively fixed; finding 2 is fixed in the paired tables but not in two §2 status rows; finding 4 (provenance) remains open. The original findings are retained below as the audit record.

Verification performed on the corrected files:

- **(a) Statistics reconcile.** `g1-report.json` now contains exactly the recomputed values from `trials.jsonl`: gpt-4o-mini native−dsh mean −0.125, z −0.5517, CI [−0.500, 0.250]; deepseek-chat mean −0.250, z −1.5275, CI [−0.625, 0]; `comparisonConvention` documents the reason. `run-report.md` §3, `g1-decision.md` acceptance row and final-report §1/§5 rows match. The final-report §2 paired table is the exact negation of `e1e2-2026-11-27T10-30-44-399Z/selection-report.json` (including CI endpoints), and the six-model screening table is the exact negation of `e1e2-2026-11-27T10-49-10-118Z/selection-report.json` (`ling-3.0-flash` E1 CI [0.0417, 0.5417] = negation of [−0.5417, −0.0417]). The harness call sites (`run-g1-grid-v14.mjs:303-307`, `run-e1e2.mjs:250-254`) now pass `(dsh, native)` / `(kernel-only, cognitive)` with comments recording `pairedDifferences = treatment − baseline`. E2-tightened (+0.5692), paired-sealed (−1.0), E5 and E7 values were not affected and remain correct.
- **(b) Forbidden language: still clean.** No banned phrase was introduced; scan hits remain disclaimers/negations. "Observed improvement on that one model" (final-report line 164) is accompanied by a named paired z and CI and by explicit "still fails 1.96 / not a replicated property", so §1.2 is not violated.
- **(c) Stale contradictions: mostly removed.** Final-report line 38 now says the cross-runtime arm was run, gate G4 (line 184) no longer says "no second runtime", the live-runs list includes G1, and the claims-table row is in the table. One exception remains (condition 3 below). Older, time-stamped run reports still say "no cross-runtime arm was run"; they describe their state before G1 and are outside the requested scope.
- **(d) §9 is accurate except for the provenance bullet and an omission.** It correctly describes the sign corrections and harness fixes. It does not mention the two §2 status rows that still carry the old signs (condition 2), and its claim "the G1 artifacts are committed together with it" (line 280) is false against `git status --short` (condition 1). Its statement "No result changes from null to significant" holds under the pre-registered |z| ≥ 1.96 rule.
- **(e) Null verdicts unchanged.** All G1 and E1/E2 comparisons remain |z| < 1.96 with CIs including 0. `ling-3.0-flash` E1 now has CI [0.0417, 0.5417], which excludes 0, but z = 1.8209 < 1.96 and the report explicitly withholds replication and a capability claim; no result was promoted.

**Remaining conditions (close before treating the reports as citable):**

1. **Provenance (mandatory).** `git status --short` still shows `integrations/deepseek-harness/src/index.ts`, `index.test.ts`, `package.json`, `final-report.md`, `run-e1e2.mjs`, `runtime-availability-check.md` as modified and all G1 artifacts (including `g1-report.json`, `run-report.md`, `g1-decision.md`, the pre-registration and harness) as untracked. Commit the DSH fix and G1 artifacts together, record the actual source commit in `g1-decision.md` / `run-report.md` / `preflight.json` / `g1-report.json`, and correct final-report §9 line 280 to match reality (or explicitly disclose the uncommitted working tree with a content hash of the changed files). Do not leave the false "are committed" statement in §9.
2. **Residual sign errors in final-report §2 status rows (mandatory).** Line 47 still reads "Best paired z = 0.4237 (deepseek-chat, cognitive − kernel-only); gpt-4o-mini paired z = −1.0"; under the corrected convention gpt-4o-mini E1 is **+1.0000** (the best) and deepseek-chat E1 is **−0.4237**. Line 48 still reads "deepseek-chat z = −1.3229"; the corrected E2 value is **+1.3229**. These directly contradict the corrected table at lines 73–76. Update both rows and add them to the §9 list of corrected items.
3. **Stale selection rationale in final-report line 172 (mandatory).** "The model was selected on a screening z of 1.5275" conflicts with the corrected screening table (lingsante E1 = −1.5275; the largest positive screening z is now ling-3.0-flash +1.8209). Qualify it as "under the earlier inverted convention" or restate it consistently with the corrected table. No sealed result changes.

These are reporting/provenance closures only: they require no new run, no threshold change and no new capability claim. Once applied, the review converts to **APPROVE**.

---

## Verdict

**REJECT as citable evidence in its present form.** The underlying experiment is sound and its null conclusion is correct; the *reporting* contains a material sign error in the primary paired statistics (shared with other in-scope reports), stale contradictions, and provenance/disclosure gaps. Re-review after the mandatory corrections below. The DSH fix itself is technically sound and the §1.2 language contract is respected.

---

## Findings

### 1. [HIGH] Paired statistics are sign-inverted relative to their declared direction

Root cause: `src/evaluation/stats.ts:51-55` defines `pairedDifferences(baseline, treatment)` as `treatment[i] - baseline[i]`. `run-g1-grid-v14.mjs:298-301` passes native as `aTrials` and dsh as `bTrials` but labels the result `native-minus-dsh`. The reported values are therefore `dsh − native`.

Recomputed from `trials.jsonl` (8 paired tasks, seed 1337 / 2000 bootstrap iterations):

| Model | native / dsh | correct native − dsh diffs | mean | z | 95% CI | reported (wrong) |
|---|---|---|---:|---:|---|---|
| gpt-4o-mini | 3/8 vs 4/8 | `[0,0,+1,−1,−1,0,0,0]` | −0.125 | −0.5517 | [−0.500, 0.250] | +0.125, +0.5517, [−0.250, 0.500] |
| deepseek-chat | 4/8 vs 6/8 | `[0,0,0,−1,0,−1,0,0]` | −0.250 | −1.5275 | [−0.625, 0] | +0.250, +1.5275, [0, 0.625] |

`|z|` and the null verdict are unchanged, but the direction is reversed: **DSH passed more tasks than native on both models**, whereas the documents say native is ahead ("directions are positive for both models", run-report §3 line 53). Affected: `g1-report.json` `comparisons`, run-report §3 table and prose, `g1-decision.md` acceptance-evidence row, final-report §1 lines 7/21 (magnitudes only).

**Required correction:** fix the call site so the computed differences are `native − dsh` (swap the two arguments to `pairedCompare`), regenerate `g1-report.json` with the four numbers above (negating all samples negates and swaps the bootstrap CI bounds under the same seed), and update every document to signed values. Replace run-report line 53's positive-direction claim with a statement that both comparisons are null and that native is numerically behind on both models. Do not cite the old values.

### 2. [HIGH] The same inverted convention propagates into `final-report.md` §2 and §1 (in scope)

`run-e1e2.mjs:244-251` calls `pairedCompare(cognitive, kernel)` and `pairedCompare(cognitive, no-learning)` while §2 of the final report labels the rows "cognitive − kernel" and "learning − equal-compute". From the absolute rates printed in the same report: gpt E1 = 27/72 − 26/72 = **+0.0139** (reported −0.0139); deepseek E1 = 49/72 − 50/72 = **−0.0139** (reported +0.0139); deepseek E2 = 49/72 − 45/72 = **+0.0556** (reported −0.0556). `z` signs invert with them (gpt E1 +1.0, deepseek E1 −0.4237, deepseek E2 +1.3229). No result crosses 1.96.

Consequently final-report §1 lines 47–48 ("Best paired z = 0.4237 (deepseek-chat)", "deepseek-chat z = −1.3229") and §2 line 78 ("E2 is null or negative on both") are directionally wrong.

**Required correction:** recompute and relabel every paired row in final-report §2 and the direction sentences in §§1–2 from the absolute rates, and audit all `pairedDifferences` call sites program-wide (E5's `gated_minus_always` / `sleep_minus_always` naming is correct; E1/E2 and G1 are inverted). State explicitly that the changes do not alter any null verdict.

### 3. [MEDIUM] Stale statements in `final-report.md` §§1 and 3 contradict the G1 result

- §1 line 38: "No cross-runtime arm was run; ... blocked by a DSH v4 message-format incompatibility" contradicts lines 7 and 21, §2 E4, §3 G1 and §5 line 234, all of which report a live native + DSH 2×2 grid.
- §3 G4 row (line 184): "no second runtime" is now false — native + real DSH are a working two-runtime grid.
- §1 "Live runs" list (line 6) omits the G1 run ID.

**Required correction:** update line 38 to say the DSH blocker was resolved and the grid was executed with null paired results and no transfer claim; change G4 to "no gain to replicate (second runtime now available: native + DSH)"; add `g1-grid-v14-2026-11-27T14-13-24-482Z` to the live-runs list.

### 4. [MEDIUM] Provenance: the cited commit does not contain the source that produced the data

`git rev-parse HEAD` returns `86576a81349e31d1ac8f05ae63c95054954f03f8`, matching the reported commit, but `integrations/deepseek-harness/src/index.ts`, `src/index.test.ts` and `package.json` (the DSH fix), plus `final-report.md` and `runtime-availability-check.md`, are modified in the working tree; `g1-decision.md`, the v14 pre-registration, both harness scripts and all G1 results are untracked. The run cannot be reproduced from the cited commit, yet E10 requires a commit hash for every number.

**Required correction:** commit the DSH fix and G1 artifacts and record the actual source commit in `g1-decision.md`, the run report, `preflight.json` and `g1-report.json`; alternatively disclose explicitly that the run used an uncommitted working tree and record a content hash of the changed files. Do not describe the cited hash as fully reproducing the run until this is done.

### 5. [LOW–MEDIUM] Aborted pre-flight attempts are not individually disclosed

The results directory also contains `g1-grid-2026-11-27T14-03-23-665Z-preflight`, `g1-grid-2026-11-27T14-04-40-696Z-preflight` and `g1-grid-v14-2026-11-27T14-12-58-465Z-preflight`, in addition to the two invalid runs that are disclosed. The documents refer to "pre-flights" only generically (run-report §4; preregistration §5 and §6).

**Required correction:** enumerate all aborted attempts with run ID, stage reached, reason, scored/unscored status and any provider spend (stating that DSH-side spend is not exposed by the CLI). None may be cited as evidence.

### 6. [LOW] Pre-registered V1/V2/V3 validity gates are not recorded as such

`preregistration-v14-g1-grid-corrected.md` §4 requires V1 (plugin admitted), V2 (non-empty answer for every trial) and V3 (verifier codes only 0/1) checked before scoring. `preflight.json` records only two `nonEmpty` checks and no gate booleans. `trials.jsonl` supports V2 (32/32 non-empty) and V3 (codes 0/1 only), but there is no explicit gate ledger, and V1's evidence lives in a different document.

**Required correction:** add a `validity-gates.json` (or equivalent) with V1/V2/V3 booleans and the evidence pointers, or amend the run report to name exactly where each gate was evaluated before scoring.

### 7. [LOW] Cost sentence implies an unmeasurable aggregate

Run-report §4 line 63 correctly says no aggregate USD total is asserted and DSH cost is not claimed; line 64 then says "Total spend remains on the order of cents." In context this reads as a grid-wide total despite DSH-side spend being unmeasured. Verified as correct: native ledger = 16 calls, 2,880 tokens, **USD 0.0008925949** (exact sum of `cost-ledger.jsonl`), with all 16 DSH entries `null`.

**Required correction:** restrict the statement to the measured native-arm spend and say explicitly that total grid spend (including DSH) is unknown, not "on the order of cents".

### 8. [LOW] Unsupported screening comparison

Run-report §3 line 53: "matching the largest value in the earlier six-model screening." The screening also contains |z| = 1.8209 (`ling-3.0-flash` E1), which is larger; after finding 1 the comparison is even less apt.

**Required correction:** delete the comparison or qualify it precisely.

### 9. [LOW] Claims-table formatting

Final-report line 234 (the G1 row) is separated from the §5 table by a blank line, so it does not render as a table row.

**Required correction:** move the row into the table.

---

## Checks that passed

- **§1.2 forbidden language: compliant.** The only grep hits are negations/disclaimers ("not claimed as validated", "No Kilo validation", "not generalised", "unvalidated solvability", "invalidated"). No relative-% improvement, unqualified "significantly better", "self-improving", "learns from experience", "generalises", "state of the art", internal-set "proven/demonstrated/validated", or global "default-deny security" claim appears. The final-report language-audit statements (lines 9, 269) remain accurate.
- **Pass rates, trial counts, infra failures: consistent.** 3/8, 4/8, 4/8, 6/8; 32 trials; 0 infra failures; 16 native ledger entries; CIs include 0 and `|z| < 1.96` as reported (only their sign is wrong).
- **Invalid-run discipline: mostly good.** The v13 run `g1-grid-2026-11-27T14-06-43-553Z` and the aborted `g1-grid-2026-11-27T14-05-00-569Z` are disclosed as invalid/unscored/harness-artifact and are not cited. Add the preflights per finding 5.
- **G1 vs E4 distinction: maintained.** g1-decision, run-report §8, preregistration §3, runtime-availability-check §Decision and final-report §2 E4/§5 all say E4 (sealed cross-runtime transfer) is unrun, no candidate gain, no sealed access, G4 not evaluated, no capability or transfer claim. Exceptions are the stale sentences in finding 3.
- **Cost honesty: good apart from finding 7.** Native measured exactly; DSH explicitly not claimed; no numeric aggregate asserted.
- **DSH fix: technically sound.** The installed `dsh-llm` types confirm `MessageSourceMap` is a merge-extensible interface, `ContextFormed` is exported and requires `sections` for `form: 'snapshot'`, and `createUserMessage` performs no source-kind validation at runtime. `COGNITION_SOURCE_KIND = "ntox-cognition"` with `{ kind, form: 'snapshot', sections }` therefore satisfies both the type contract and v4 admission; `latestUserText` skips that kind on subsequent step-1 reads; `index.test.ts:123` expects `ntox-cognition`; the real-CLI + stub conformance showed the episode in the provider request. Minor residual: `package.json` `peerDependencies` still pin `@deepseek-ai/dsh-*` to `^0.1.0-rc.6` while `engines.dsh` advertises `^0.1.0-rc.6 || ^0.2.2-rc.5` — document that 0.2.2-rc.5 is runtime-tested but not the build-time type target, or align the ranges.

## Required before this review can approve

Findings 1, 2, 3 and 4 are mandatory (1 and 2 must be corrected in the JSON and in every document, with the corrected values shown above). Findings 5–9 should be applied in the same pass; they do not change any scientific conclusion but are needed for a clean audit trail. No threshold, pre-registration rule or sealed-suite state needs to change, and no new run is required: the correction is a recomputation and relabelling of existing data.
