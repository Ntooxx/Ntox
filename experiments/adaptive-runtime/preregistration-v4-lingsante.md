# Pre-registration v4 — sealed confirmation, lingsante

**Status:** registered before any freeze or sealed scoring in this run, 2026-11-27.
**New run ID required:** yes. Reason: the model and decision set differ from v1; the v1 freeze was already scored once.

| Item | Value |
|---|---|
| Selected model | `inclusionai/lingsante-3.1-air-vl` |
| Selected arm | cognitive context injected (same context as the screening run) |
| Basis | six-model screening `e1e2-2026-11-27T10-49-10-118Z`; E1 paired z = +1.5275, 95% CI [0, 0.1667] |
| Important limitation | That z did **not** clear the pre-registered threshold of 1.96. This run is a sealed confirmation observation, not a credited effect |
| Sealed suite | Reviewed external suite, `reviewedBy` set under operator delegation |
| Freeze | One freeze in a fresh sealed store; decisions hash pinned to this file |
| Scoring | Exactly once, after freeze, with per-task answer files |
| Cost accounting | Every API call's `usage.cost` appended to `cost-ledger.jsonl` and summed |
| Reporting | Absolute 0–8 pass count, per-task outcomes, running cost. No paired sealed baseline exists, so no effect claim is made |

No threshold is changed. No promotion follows from this run.
