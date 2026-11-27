# E7 rerun (v9) — e7-branching-v9-2026-11-27T12-42-08-962Z

**Decisions:** preregistration-v9-e7-valid-models.md (`02dd28674b97e29f90fca1545b8a4650540654641c3e86c36253ba2e4596c461`) · **Code commit:** d5d89f9f8a326fdedad581c45f840066193c3e9f

**Validity:** V1 parse failures 0/64; V2 differentiated K=3 tasks deepseek/deepseek-chat=6, openai/gpt-4o-mini=6

## Absolute sealed results

| Model | Arm | Freeze | Passed / total | Harness tokens | Padded |
|---|---|---|---:|---:|---:|
| deepseek/deepseek-chat | K1 | seal-4a83c558 | 6/8 | 1394 | 192 |
| deepseek/deepseek-chat | K3 | seal-b37591fd | 6/8 | 1594 | 0 |
| openai/gpt-4o-mini | K1 | seal-26f47d78 | 3/8 | 1615 | 192 |
| openai/gpt-4o-mini | K3 | seal-9ba32b5b | 2/8 | 1445 | 0 |

## Paired comparisons (K=3 − K=1)

| Model | K=1 | K=3 | Paired z | 95% CI | z ≥ 1.96 |
|---|---:|---:|---:|---|---|
| deepseek/deepseek-chat | 6/8 | 6/8 | 0.0000 | [0.0000, 0.0000] | not cleared |
| openai/gpt-4o-mini | 3/8 | 2/8 | -1.0000 | [-0.3750, 0.0000] | not cleared |

**Decision:** NULL: no model cleared the pre-registered threshold

**API cost:** USD 0.00398932. Full ledger in `cost-ledger.jsonl`.

## Limitations

- Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty
- V2 establishes differentiated scores, not selection of a non-default procedure
- Arms differ in both branch count and potentially selected procedure; not a pure K manipulation
- The world model is the same model that answers; imagination compute is part of the treatment
- Equal budget holds at harness accounting level, not API token level
- Progress and risk estimates are self-reported and uncalibrated
- K=1 answer per task; no latency analysis
- Senior review is agent-performed under explicit operator delegation, not independent human review
- No second runtime
