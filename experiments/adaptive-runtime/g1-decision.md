# G1 decision record — second runtime and live 2×2 grid

**Date:** 2026-11-27
**Source commit:** `f30969f46e0fe3eac8892162e8cf4639fdfeb48d` — contains the DSH fix and all G1 artifacts. The run itself was executed at pre-run commit `86576a8`; no threshold or source change was made between freezing the design and the run except the harness sign-convention correction documented in `final-report.md` §9.
**Parent:** `phase-6-decision.md`, `runtime-availability-check.md`
**Decision:** The DSH v4 message-format blocker is resolved and a live 2×2 model × runtime grid was executed on native + real DSH 0.2.2-rc.5. **G1's grid mechanic is satisfied.** E4 (sealed cross-runtime transfer) remains unrun and G4 is not evaluated. No threshold was changed and no capability claim is made.

---

## Delivered

- `integrations/deepseek-harness/src/index.ts`: producer-owned `ntox-cognition` message-source kind replacing the retired v4 `plugin` wrapper; source-kind-aware `latestUserText`; `ContextFormed` import and module augmentation.
- `integrations/deepseek-harness/package.json`: `engines.dsh: ^0.1.0-rc.6 || ^0.2.2-rc.5` declaring the two runtime lines actually built and tested against.
- `integrations/deepseek-harness/src/index.test.ts`: expectation updated to the new source kind.
- `experiments/adaptive-runtime/preregistration-v13-g1-grid.md`, `preregistration-v14-g1-grid-corrected.md`: designs written before their calls.
- `experiments/adaptive-runtime/run-g1-grid.mjs`, `run-g1-grid-v14.mjs`: harnesses; v14 fixes store isolation and the DSH answer channel.
- `experiments/adaptive-runtime/results/g1-grid-v14-2026-11-27T14-13-24-482Z/`: preflight, trials, cost ledger, raw answers, `g1-report.json`, `run-report.md`.
- Updated `runtime-availability-check.md` and `final-report.md`.

## Acceptance evidence

| Requirement | Evidence |
|---|---|
| Second runtime accepts NTOX cognition under format v4 | Real DSH CLI 0.2.2-rc.5 + streaming local stub: baseline recall `unknown`, NTOX recall `orion-lighthouse`, injected episode present in provider request; zero API spend |
| Live 2×2 grid | 2 models × 2 runtimes × 8 public tasks = 32 scored trials, 0 infrastructure failures; v14 pre-registration written before calls |
| Paired statistics | native − dsh: z = −0.5517, CI [−0.500, 0.250] (gpt-4o-mini); z = −1.5275, CI [−0.625, 0] (deepseek-chat). Both null at \|z\| ≥ 1.96. Signs corrected after review detected an argument-order inversion in the first report draft |
| Honest cost | native arm 16 calls / 2,880 tokens / USD 0.0008925949; DSH-side usage not exposed by CLI and explicitly not claimed |
| Invalid runs disclosed | `g1-grid-2026-11-27T14-05-00-569Z` (aborted in preflight) and `g1-grid-2026-11-27T14-06-43-553Z` (last-line answer extraction and real-store capture) are invalid, unscored and not cited |
| No regression | `verify:all` 14/14 (173 test files / 1808 tests), `runtime:test` green, adapter typecheck/test/build and Kilo typecheck/build green |

## What this does NOT establish

- No cross-runtime **transfer** result: E4 needs a candidate with a measured gain and a sealed suite scored once; neither exists. G4 is not evaluated.
- No Kilo validation: the published CLI does not implement the adapter's private NDJSON protocol; Kilo remains excluded.
- No runtime equivalence: answer channels differ (workspace artifacts on DSH, model text on native) and four DSH trials used a stdout fallback; the verifier and suite were identical.
- No significance: both paired comparisons are null, one attempt and one seed, public suite only, sealed suite untouched.

## Programme status

G1 is closed at the mechanics level. The remaining binding blockers for a capability claim are unchanged: a real candidate with a measured effect (E3), a sealed cross-runtime test (E4), and an independent human judge with non-synthetic traces for E6. Nothing in this record changes a threshold or promotes a harness patch.
