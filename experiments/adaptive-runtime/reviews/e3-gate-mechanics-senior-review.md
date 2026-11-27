# Senior Engineering Review — E3/E8 gate mechanics

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27. **Not an independent human review.**
**Scope:** run `e3-gate-mechanics-2026-11-27T13-16-01-296Z` — `gate-mechanics-report.json`, `run-report.md`, `mechanics-ledger.jsonl`, `preregistration-v10-e3-gate-mechanics.md`, `run-e3-gate-mechanics.mjs`; plus superseded run `e3-gate-mechanics-2026-11-27T13-15-36-091Z`.

## Evidence inventory

| Item | Value |
|---|---|
| API calls / sealed access / git operations | 0 / 0 / 0 |
| Track A | 4 real paired cases: v5 paired-sealed (deepseek, lingsante) and v9 E7 (deepseek, gpt-4o-mini) |
| Track A outcome | All 4 rejected: `validity=true, activation=false, significance=false`, reason "mechanism beacon never fired" |
| Track B outcome | Synthetic credit adopted (z ≈ 2.6458, failure gain 1, drift 0, margin 1); 2 signed candidates; both rollbacks byte-identical; 0 violations |
| Superseded run | First mechanics run paired each arm with itself; documented in the corrected artifacts; not cited |

## Epistemic checks

| Check | Finding |
|---|---|
| Design written before run? | Yes. v10 pre-registration names both tracks, the neutral candidate and the synthetic sealed-like object |
| Real trials used only where claimed? | Yes. Track A reads existing v5/v9 result artifacts; Track B labels every input synthetic |
| Sealed access? | None. No `score.mjs` invocation; synthetic `freezeId` is literally `synthetic-pipeline-not-a-real-freeze` |
| Promotion? | None. Temporary genome root and keys, `gitEnabled=false`, real active genome untouched |
| Thresholds changed? | No. `DEFAULT_THRESHOLDS` used as-is |
| Capability/gain claim? | None made |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| Medium | The first mechanics run paired each arm with itself rather than baseline against treatment | Documented as superseded in the corrected report; not cited as evidence. Rejection outcome unchanged because no beacon fired |
| Medium | Track A cannot test significance or Two-Gate rejection without fabricating an activation beacon | Declared in v10. G2 is evaluated only as inert-candidate rejection on real data |
| Medium | Track B uses synthetic trials and a synthetic sealed-like object | Declared prominently in v10 and both artifacts. G3/G4 machinery exercised, but no real G3/G4 claim follows |
| Low | Two synthetic candidates were accepted and signed | Contained in a temporary root; no real promotion; signatures and rollbacks verified |

## Adversarial pass

Rejected readings: (1) "a candidate was promoted" — only a temporary synthetic candidate was written; (2) "the synthetic sealed-like object is a sealed result" — its freeze id and hashes are literal `synthetic`; (3) "the engine was shown to credit real improvements" — Track A rejected every real case at activation. No benign-looking report smuggles an evolution claim through.

## Verdict

**APPROVE** for publishing the mechanics findings: G2 inert-candidate rejection on real data, and signed-candidate/rollback mechanics under a clearly synthetic track.

**REJECT** for any claim that harness evolution was credited, promoted, or improved anything. E3 remains "not evaluated as a gain"; G3/G4 as real claims remain unevaluated.

### Conditions to clear

1. Cite the superseded run disclosure whenever citing Track A.
2. Label Track B synthetic in every citation; never call its sealed-like object a sealed result.
3. Do not describe the temporary candidate as a promotion.
4. Label this review as delegated agent review, not independent human review.
