# Senior Engineering Review — paired sealed baseline

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27. The operator selected workstream W1 in this session; that delegation covers an agent-performed review of this run. **This is not an independent human review.**
**Scope:** run `paired-sealed-2026-11-27T11-18-23-675Z` — `paired-sealed-report.json`, `run-report.md`, `cost-ledger.jsonl`, `seal-access/*.jsonl`, `preregistration-v5-paired-sealed.md`, `run-paired-sealed.mjs`.
**Out of scope:** task content, expected answers, E2–E8 results, cross-runtime transfer, any promotion decision.

## Evidence inventory

| Item | Value |
|---|---|
| Commit | `46d423fd1218c7df288f6c51be2c4ef6491708bb` |
| Decisions hash | `5b5f8aa9969ddf45af06e67f9f5b9397880439fc7b3198e803e2f73276d63c24` (pinned by all four freezes) |
| Suite / verifier hashes | `6ff8d51c…414d01` / `2dd63bc4…56370c` (byte-identical across four copies) |
| Freezes | `seal-61a7a7fb`, `seal-e311e3c1`, `seal-2f30b085`, `seal-ce5f8123` — all written 11:18:23Z, before any model call |
| Scores | One per freeze, 11:19:42–43Z; per-freeze access logs show freeze → 8 verify → score, no refusals |
| Cells | 2 models × 2 arms × 8 tasks = 32 calls; 0 infrastructure failures |
| Paired results | lingsante 4/8 vs 3/8, z = −1.0000, CI [−0.3750, 0]; deepseek 6/8 vs 6/8, z = 0, CI [0, 0] |
| API cost | USD 0.00185266, every call logged with running total and prompt/completion split |
| Source changes | None. Two new files only: the pre-registration and the runner |

## Epistemic checks

| Check | Finding |
|---|---|
| Hypothesis, arms, n, metrics, stopping rule written before run? | Yes. v5 hash is in the start ledger record and in all four freezes; freezes precede calls |
| Selection and sealed sets disjoint? | Yes. Different IDs (`sel-*` vs `seal-*`) and different inputs; sealed read only after freezes |
| Sealed scored at most once after freeze? | Yes. One score per freeze; no earlier freeze re-scored; four distinct stores for the four cells |
| Equal-compute no-learning control in this sealed run? | No. v5 declares this explicitly; E2 remains the selection-set control. Not a hidden omission |
| Paired per task, absolute rates, CI, cost? | Yes. Alignment by task ID, bootstrap percentile CI (seed 1337, 2000 resamples), per-call ledger |
| Null/negative recorded with same detail as positive? | Yes. Both null comparisons have full rates, z, CI and cost |
| Generalisation beyond tested models? | None made |

## Engineering checks

| Check | Finding |
|---|---|
| Trust boundaries | `sealed/score.mjs` untouched; token never written to repo (hash only); four isolated temp stores |
| Immutability | Kernel, policy and frontend unchanged; no new source files in `src/` |
| Replay / audit | Append-only cost ledger with running totals; per-freeze access logs copied into the result directory |
| Promotion | No candidate, no signing, no promotion attempted |
| Reproducibility | The runner is new and untested outside this run; the baseline gate rerun is recorded in the final report |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| Medium | Four freezes instead of one could be misread as weakening the "one score per freeze" rule | v5 pre-registers it before the run; each freeze has exactly one score; all pins identical. Disclose prominently, do not hide |
| Medium | Output tokens differ between arms; deepseek cognitive `seal-01` hit the 256-token cap while kernel used 65 | Declared limitation in v5 and the run report. Not treated as an effect or hidden |
| Medium | K=1 per task versus K=3 in the selection design; paired estimate is coarse | Declared in v5. Report as a limitation |
| Medium | Cognitive context is one fixed prefix, not per-task adaptive state | Declared. No memory, evolution or branching mechanism is exercised |
| Low | lingsante cognitive count (3/8, tasks `seal-02/03/08`) exactly reproduces v4 under a fresh freeze | Record as an observation only. Do **not** close the sealed README's "determinism pilot: same answers scored twice" item — answers were regenerated, not re-scored |
| Low | No equal-compute arm at sealed level | Keep E2 as the only equal-compute evidence; no claim that sealed arms are compute-matched |

## Adversarial pass

Three misleading readings were constructed and rejected:

1. *"Deepseek cognitive cost ~3× on `seal-01`, so cognition changed behaviour."* Rejected: both arms scored 6/8 with identical pass sets and paired z = 0.
2. *"Lingsante kernel 4/8 vs cognitive 3/8 proves the cognitive layer harms performance."* Rejected: z = −1.0 with CI [−0.375, 0] includes 0, n = 8, one model, no equal-compute sealed control.
3. *"Four freezes allow cherry-picking a favourable cell."* Rejected: all four cells are pre-registered and published; no cell is omitted, and the decision rule was fixed before any call.

No benign-looking report passes the checks while smuggling in a capability or harm claim.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing the two null paired sealed results, the per-task outcomes and the exact cost ledger as observations.

**REJECT** for any capability, harm, transfer, improvement or generalisation claim based on this run.

### Conditions to clear

1. Publish only absolute rates, paired z, 95% CI, cost, per-task outcomes and the null decision.
2. Disclose the four-freeze/four-store design and the byte-identical suite/verifier pins in any citation.
3. Disclose the output-token imbalance and K=1 limitation.
4. Label this review as delegated agent review, never independent human review.
5. Leave E2–E8 statuses unchanged; no promotion follows from this run.
