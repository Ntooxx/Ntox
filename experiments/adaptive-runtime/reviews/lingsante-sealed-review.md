# Senior Engineering Review — lingsante sealed confirmation

**Reviewer identity:** agent under the standing operator delegation, using `skills/Research/46_Senior_Engineering_Review.md`, 2026-11-27.
**Scope:** run `sealed-lingsante-2026-11-27T11-01-26-278Z`, `confirmation-report.json`, `cost-ledger.jsonl`, `preregistration-v4-lingsante.md`.

## Evidence inventory

| Item | Value |
|---|---|
| Freeze | `seal-628f045b` in a fresh sealed store (no prior freeze) |
| Decisions hash | `2b7b91d1dbc43203dad023b492990d8e4da386cce5a05af435b5eead9ec2f614` |
| Model / arm | `inclusionai/lingsante-3.1-air-vl`, cognitive context |
| Result | 3/8 tasks passed |
| API cost | USD 0.00041922 across 8 logged calls |
| Cost ledger | `results/<run>/cost-ledger.jsonl` with running totals after every call |

## Findings

| Severity | Finding | Disposition |
|---|---|---|
| Medium | This is a single sealed score with no paired baseline; 3/8 cannot be interpreted as an effect | Report as an observation only. No E1/E2/E3/E4 claim |
| Medium | Model was selected on a screening z of 1.5275, below the 1.96 threshold | Documented in v4 pre-registration; no threshold was lowered |
| Low | Five of eight sealed tasks failed, including tasks both earlier models often solved | Recorded; no capability claim |
| Low | Fresh seal store was copied from the reviewed suite, preserving `reviewedBy` and hash pins | Verified; freeze and score each occurred once |

## Adversarial pass

The misleading reading "this confirms lingsante benefits from cognition" was rejected: there is no sealed baseline arm, and the only paired evidence for this model was below threshold.

## Verdict

**APPROVE_WITH_CONDITIONS** for publishing 3/8 and the exact cost ledger as an observation.

**REJECT** for any capability, transfer or improvement claim based on this run.
