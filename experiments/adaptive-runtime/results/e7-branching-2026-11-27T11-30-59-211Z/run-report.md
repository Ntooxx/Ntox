# E7 live predictive branching — e7-branching-2026-11-27T11-30-59-211Z

**Decisions:** preregistration-v7-e7-branching.md (`7a40feedb0225e8585b5960db6c96746370250cb57c29e54bc905e87c05b0703`) · **Code commit:** 46d423fd1218c7df288f6c51be2c4ef6491708bb

## Absolute sealed results and harness accounting

| Model | Arm | Freeze | Passed / total | Harness tokens | Padded tokens |
|---|---|---|---:|---:|---:|
| inclusionai/lingsante-3.1-air-vl | K1 | seal-e3407531 | 6/8 | 3005 | 192 |
| inclusionai/lingsante-3.1-air-vl | K3 | seal-3c2ea497 | 6/8 | 3096 | 0 |
| deepseek/deepseek-chat | K1 | seal-e286223c | 6/8 | 1391 | 192 |
| deepseek/deepseek-chat | K3 | seal-a259d973 | 6/8 | 1567 | 0 |

## Paired comparisons (K=3 − K=1)

| Model | K=1 | K=3 | Paired z | 95% CI | z ≥ 1.96 |
|---|---:|---:|---:|---|---|
| inclusionai/lingsante-3.1-air-vl | 6/8 | 6/8 | 0.0000 | [0.0000, 0.0000] | not cleared |
| deepseek/deepseek-chat | 6/8 | 6/8 | 0.0000 | [0.0000, 0.0000] | not cleared |

**Decision:** NULL: no model cleared the pre-registered threshold

**API cost:** USD 0.00616972. Full per-call ledger in `cost-ledger.jsonl`.

**Treatment-validity disclosure:** all 32 lingsante world-model estimates were unparseable and fell back to 0.5/0.5, so its three candidates tied and `planBranching` selected `direct` by its declared tie-break. Deepseek's estimates parsed but also selected `direct` on all 8 K=3 tasks. The K=3 arm therefore applied the same procedure as K=1 on every task: the paired null compares 16 extra world-model calls per model, not a change of selected procedure. This run does **not** establish whether branch-based procedure selection helps. There were also 64 world-call and 9 answer-call retries after empty model responses; each was charged and logged.

## Interpretation

These are paired sealed observations on two named models, not a capability claim. Harness-reported pass values are placeholders; the authoritative pass result comes from the sealed controller. No promotion or generalisation follows.

## Limitations

- Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty
- Arms differ in both number of imagined branches and the procedure that may be selected; not a pure K manipulation
- The world model is the same model that answers; imagination compute is part of the treatment
- Equal budget holds at harness accounting level, not API token level; K=3 makes more model calls
- Progress and risk estimates are self-reported and uncalibrated
- K=1 answer per task; no latency analysis
- Senior review is agent-performed under explicit operator delegation, not independent human review
- No second runtime: no DSH/Kilo CLI binary available
