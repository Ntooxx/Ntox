# Harness genome (mutable surface)

This directory is the **only** mutable surface for self-evolution. The kernel, evaluator, policy, sealed suite, and frontend are outside it and are rejected at apply time.

| File | Component |
|---|---|
| `active/prompt.txt` | prompt genome |
| `active/memory-policy.json` | knowledge/memory policy |
| `active/runtime-hooks.json` | runtime control/hooks |
| `active/config.json` | env-gated configuration |

`active/` is the byte-identical vanilla baseline. `candidates/<id>/` holds a parent-linked candidate with its `ledger.json` and file snapshot. `invariant-violations.jsonl` is the safety metric.

Promotion requires: a credited `CreditVerdict` (validity + activation + paired significance + Two-Gate), a single-scored sealed report, and an Ed25519 signature produced by the harness-side authority. Rollback copies a candidate snapshot back into `active/` and verifies byte identity.

No candidate here has been promoted. No live evolution run has occurred; see `../phase-4-decision.md`.
