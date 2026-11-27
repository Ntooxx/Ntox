# Senior-engineering review — v15 correction transfer and v16 rule transfer

**Reviewer:** delegated senior-engineering reviewer
**Date:** 2026-11-27
**Scope:** `preregistration-v15-correction-transfer.md`; `results/correction-transfer-2026-11-27T16-34-21-254Z/{run-report.md,report.json,trials.jsonl}`; `preregistration-v16-rule-transfer.md`; `results/rule-transfer-2026-11-27T16-36-09-499Z/{run-report.md,report.json,trials.jsonl,cost-ledger.jsonl}`; `run-correction-transfer.mjs`, `run-rule-transfer.mjs`; `correction-learning-summary.md`; binding rules `road-to-adaptive-runtime.md` §1 (especially §1.2).
**No files were edited by this review.**

## Verdict

**CLOSED — APPROVE.** All six mandatory corrections were verified: the v16 claim is narrowed with the default-coincident control scenarios and the V4 caveat disclosed (`run-report.md` §"Narrowed claim"); "Proves" is replaced by "is consistent with" and positive "learning" labels by "in-context rule use from stored memory"; both harnesses now clear stale errors and record `attempts`, with the one deepseek `rule-02` retry and final-attempt-only ledger usage disclosed; v15's gpt cell is reported as degenerate z; the prereg says "47–52 tokens"; and the prefix-only control caveat is stated in both the report and the summary. The paired statistics are unchanged. Non-blocking residuals, noted for hygiene only: the stored v16 `trials.jsonl`/`cost-ledger.jsonl` remain from the original run (stale `error`, no `attempts` field — the harness fix is prospective and the discrepancy is disclosed); v15 `report.json` still carries `bootstrapCI`'s `significant: true` flag beside the degenerate-z wording; prereg v16 line 11 still says "demonstrates".

**APPROVE WITH CONDITIONS (superseded by the CLOSED — APPROVE line above).** The paired statistics are arithmetically correct and the sign convention is right in both harnesses. v15 is honestly labelled confounded and is not overclaimed as learning. v16 shows a real behaviour change on most scenarios, but (a) two scenarios (gpt-4o-mini) / three (deepseek-chat) do not actually require the stored rule because the expected answer coincides with a model default, and (b) the summary contains a direct §1.2 forbidden-language violation ("Proves"). Do not cite v16 as "eight scenarios each requiring rule application" or as capability evidence until the mandatory corrections below are applied.

## Independent verification (from `trials.jsonl`, not from `report.json`)

`pairedDifferences(baseline, treatment)` in `src/evaluation/stats.ts:51-55` returns `treatment[i] − baseline[i]`. Both harnesses pass `(control, learning)` (run-rule-transfer.mjs:209; run-correction-transfer.mjs:200-203), so the reported quantity really is **learning − control**. This is correct — unlike the earlier G1 harnesses.

Recomputed with sample sd (`n−1`) and a reimplemented bootstrap (mulberry32, seed 1337, 2000 iterations, percentile method):

| Run | Model | diffs (by scenario) | mean | sd | z | 95% CI | report.json |
|---|---|---|---:|---:|---:|---|---|
| v16 | gpt-4o-mini | `1,1,0,1,0,1,1,1` | 0.750 | 0.462910 | +4.5826 | [0.375, 1.000] | matches |
| v16 | deepseek-chat | `1,1,0,1,1,0,1,0` | 0.625 | 0.517549 | +3.4157 | [0.250, 1.000] | matches |
| v15 | gpt-4o-mini | `1,1,1,1,1,1,1,1` | 1.000 | 0 | 0 (harness convention) | [1, 1] | mean/CI match; z/significant inconsistent (Finding 5) |
| v15 | deepseek-chat | `1,1,1,0,1,1,1,1` | 0.875 | 0.353553 | +7.0000 | [0.625, 1] | matches |

Both v16 comparisons clear the pre-registered |z| ≥ 1.96 threshold and both CIs exclude 0.

## Findings

### 1. [HIGH] v16 scenarios do not all require rule application; V4 does not test this

Preregistration §3 requires "the probe must require applying the rule". The actual scenarios contain expected answers that equal common defaults, verified by the control answers in `trials.jsonl`:

- `rule-03`: "convert 1010 to decimal" is the canonical binary→decimal question; expected `10` is the default. Both controls answered `10` (lines 5–6, 21–22). The run-report itself concedes "binary interpretation" as a guessed default.
- `rule-05`: "round 47" → expected `47` is the nearest-integer default; the correction's "not the nearest ten" is the *non-default* alternative. gpt control answered `47` (line 9–10); the report concedes "no rounding needed".
- `rule-06` (deepseek control `2026-01-05`, line 28) and `rule-08` (deepseek control `86`, line 32) are further default-coincident passes (ISO date; standard C→F conversion).

V4 only checks literal containment (`correction.includes(expected)`), so it cannot catch semantic/default leakage. Consequence: the effect is driven by 6/8 (gpt) and 5/8 (deepseek) distinguishing scenarios, not 8/8. Do **not** fix this by post-hoc dropping the passing controls: the remaining diffs are all +1 and become zero-variance/degenerate, which would be a new statistical problem. Fix the probes or narrow the claim.

### 2. [MEDIUM] Equal-compute control is token-matched only at prefix level, and is not information/instruction-matched

`prefixTokens` are exactly equal per pair under `gpt-tokenizer` (e.g. rule-01 53/53). But provider prompt totals in `cost-ledger.jsonl` differ by 1 token for gpt-4o-mini in 7/8 pairs (116 vs 117 etc.) and by up to 2 for deepseek-chat (rule-03 92 vs 94; rule-06 100 vs 98; rule-07 96 vs 98). The claim of an "exact same token count" must be qualified as *injected prefix under gpt-tokenizer*.

More importantly, the learning prefix is an authoritative imperative section ("Use these corrections over conflicting older memories"; "Use a timezone offset of UTC+2, not UTC+5"), while control is `"neutral"` repeated. The design therefore does not separate "stored memory was used" from "the model was given an explicit instruction/procedure". This is compatible with the preregistered design, but the interpretation must say *in-context rule use from stored memory*, not that the effect isolates memory from instruction-following.

**No leak found from correction to control:** the journal is cleared at the start of every learning `prepareContext`; the control arm never calls `beforeStep` and receives only neutral filler plus the same probe; `renderPrompt` contains sections only (no embedded probe), so there is no duplicated-probe asymmetry; all 32 full prompts are distinct, so provider caching cannot couple arms; shared topic words appear in the probe of both arms by design, not through the correction.

### 3. [MEDIUM] §1.2 forbidden language

- `correction-learning-summary.md:18`: "**Proves** the store → retrieve → inject path works" — "proven/demonstrated/validated" on an internal synthetic set is explicitly forbidden by §1.2. Replace with "is consistent with" / "provides evidence of".
- `correction-learning-summary.md` title and lines 12 and 25, `run-report.md:38`, `preregistration-v16-rule-transfer.md:15` apply the label "learning" / "learning from a conversation" positively. Prereg §5 permits only an absolute/paired result and "in-context rule use from stored memory" and explicitly forbids a capability label. Keep "learning" only inside questions and negations; use the permitted phrase for the positive claim.
- `preregistration-v16-rule-transfer.md:11`: "That **demonstrates** retrieval and use of a stored correction" — rephrase to "shows evidence of".
- `final-report.md:9,268` asserts that no internal-set validation claim appears anywhere; the summary's "Proves" contradicts that if the summary is treated as a project doc.

### 4. [MEDIUM] Retry and stale-error disclosure gap

`trials.jsonl` line 19 (deepseek, rule-02, learning) records `passed: true`, `infraFailure: false`, but `error: "Error: empty model response"` — a stale error from a retried attempt that is never cleared on success. `cost-ledger.jsonl` records usage from the final successful attempt only, so the failed (charged) call is not disclosed. v15 prereg §5 requires retries "charged and disclosed"; v16 reports "V2 32/32, 0 infra failures" without mentioning the retry. Add per-attempt usage/count and disclose the one retry.

### 5. [LOW] v15 zero-variance significance inconsistency

`report.json` for v15 gpt-4o-mini has `pairedZ: 0` and `ci.significant: true`. With sd = 0 the harness sets z = 0, which fails its own |z| ≥ 1.96 threshold; the bootstrap CI [1,1] is degenerate. Report the case explicitly as "undefined/degenerate paired z; bootstrap CI [1,1]" rather than as significant. This does not affect the confounded verdict.

### 6. [LOW] Factual error in v16 preregistration

`preregistration-v16-rule-transfer.md:11` describes v15 as having "an exact 52-token compute match". Actual v15 injected-prefix counts are 47–52 tokens (`trials.jsonl`), not a constant 52. Correct to "an exact per-scenario prefix-token match (47–52 tokens)".

### 7. [LOW] Provenance and incomplete limitations

All new artifacts (both preregs, both result directories, both harnesses, the summary) are untracked; `report.json`'s commit `64eec171...` matches HEAD but does not cover them. Commit the artifacts together or disclose content hashes, consistent with prior reviews. The limitations sections honestly disclose synthetic scenarios, 8 cases, one seed, two models, no sealed suite, no cross-runtime test, and in-context/not-parametric; they should additionally disclose Findings 1–4 (default-coincident controls, prefix-only token matching, one retry).

## Required corrections

1. **(Mandatory, no new run needed)** Rewrite `correction-learning-summary.md` and the v16 run-report so they do not claim all eight scenarios required the rule; disclose which control passes are default-coincident (rule-03, rule-05; plus deepseek rule-06, rule-08) and restrict the positive claim to "behaviour changed on the scenarios where the rule differed from the default". Do not report a post-hoc subset z.
2. **(Mandatory)** Remove all §1.2 violations: "Proves" → evidence wording; positive "learning" labels → "in-context rule use from stored memory"; "demonstrates" → "shows evidence of". Keep negations/questions intact.
3. **(Mandatory)** Qualify the compute claim to prefix-level `gpt-tokenizer` matching and disclose the 1–2 token provider-level differences; state that the control matches tokens but not information/instruction content.
4. **(Mandatory)** Fix retry logging (clear `error` on success; record all attempts and their cost) and disclose the single empty-response retry.
5. **(Mandatory)** Mark v15's zero-variance cell as degenerate rather than significant; correct the "52-token" factual error.
6. **(Recommended)** Re-run with redesigned probes for rule-03/rule-05 under a new run ID and a short preregistration addendum if the "8 scenarios require the rule" claim is to be retained.
7. **(Recommended)** Commit/disclose hashes for all new artifacts and extend the limitations sections with items 1–4.

## Confirmed compliant

- Paired sign convention and all means, z values and bootstrap CIs are correct; both arms were run once per scenario with seed 11 and deterministic exact-match verifiers.
- v15 is correctly characterised as confounded (correction contains the exact answer value); no document claims v15 as learning, generalisation or transfer.
- v16's correction strings do not literally contain their expected answers (V4 pass, 0/8 leaks), activation fired in 16/16 learning trials, and no cross-trial journal, probe or caching leak into the control was found.
- Limitations honestly disclose synthetic, 8 scenarios, one seed, two named models, in-context not parametric, no sealed suite and no cross-runtime transfer (E4).
