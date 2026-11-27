# E5 live physiology — e5-physiology-2026-11-27T11-25-06-762Z

**Decisions:** preregistration-v6-e5-physiology.md (`6c7f041d03d05f8e5c75733b479ef1fa37b993766cb1e39acd1ace0cbdacca2f`) · **Code commit:** 46d423fd1218c7df288f6c51be2c4ef6491708bb

## Absolute sealed results and harness metrics

| Model | Arm | Freeze | Passed / total | Harness tokens | Store bytes | Retry loops | Consolidations |
|---|---|---|---:|---:|---:|---:|---:|
| inclusionai/lingsante-3.1-air-vl | always-retrieve | seal-b64dc6d7 | 4/8 | 2843 | 294 | 0 | 0 |
| inclusionai/lingsante-3.1-air-vl | gated | seal-003dcd3e | 5/8 | 2971 | 294 | 0 | 0 |
| inclusionai/lingsante-3.1-air-vl | gated+sleep | seal-8fd3e169 | 5/8 | 2876 | 191 | 0 | 2 |
| deepseek/deepseek-chat | always-retrieve | seal-0314820f | 6/8 | 1162 | 294 | 0 | 0 |
| deepseek/deepseek-chat | gated | seal-059abfe7 | 6/8 | 1348 | 294 | 0 | 0 |
| deepseek/deepseek-chat | gated+sleep | seal-f8d3eb6f | 6/8 | 1171 | 191 | 0 | 2 |

## Paired comparisons (treatment − always-retrieve)

| Model | Comparison | Baseline | Treatment | Paired z | 95% CI | z ≥ 1.96 |
|---|---|---:|---:|---:|---|---|
| inclusionai/lingsante-3.1-air-vl | gated_minus_always | 4/8 | 5/8 | 1.0000 | [0.0000, 0.3750] | not cleared |
| inclusionai/lingsante-3.1-air-vl | sleep_minus_always | 4/8 | 5/8 | 1.0000 | [0.0000, 0.3750] | not cleared |
| deepseek/deepseek-chat | gated_minus_always | 6/8 | 6/8 | 0.0000 | [0.0000, 0.0000] | not cleared |
| deepseek/deepseek-chat | sleep_minus_always | 6/8 | 6/8 | 0.0000 | [0.0000, 0.0000] | not cleared |

**Decision:** NULL: no contrast cleared the pre-registered threshold

**API cost:** USD 0.00341801. Full per-call ledger in `cost-ledger.jsonl`.

**Retry disclosure (correction to the runner's infra flags):** 48 answer tasks produced 66 `model_call` events and 18 `retry_success` events. Empty model-content responses were retried up to two times; each retry was charged and logged. The per-task `infraFailure` flag captured only thrown exceptions (0), so it understates empty-response retries. Those attempts are counted as failures under the pre-registered rule, never silently dropped; the final answer is from the first non-empty response.

## Interpretation

These are paired sealed observations on two named models, not a capability claim. Harness-reported pass values are placeholders; the authoritative pass result comes from the sealed controller. No promotion or generalisation follows.

## Limitations

- Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty
- Retrieved episodes are fixed synthetic text unrelated to the sealed tasks
- Equal compute holds at harness context-token level, not API token level
- Uncertainty schedule is an assumption, not a calibrated estimate
- Keyword-based consolidation clustering; cluster noise unmeasured
- K=1 per task; no latency analysis
- Senior review is agent-performed under explicit operator delegation, not independent human review
- No second runtime: no DSH/Kilo CLI binary available
