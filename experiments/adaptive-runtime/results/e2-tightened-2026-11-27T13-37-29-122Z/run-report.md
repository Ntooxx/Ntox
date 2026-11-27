# Tightened E2 replication — e2-tightened-2026-11-27T13-37-29-122Z

**Cognitive prefix:** 41 tokens; **filler:** 41 tokens (exact tokenizer match). **Seed:** 11, 3 attempts per task.

## Absolute results

| Model | Arm | Passed / trials | Pass rate | Prompt tokens | Completion tokens | Total tokens | Cost USD | Infra failures |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| openai/gpt-4o-mini | learning | 9/24 | 0.3750 | 3639 | 653 | 4292 | 0.000938 | 0 |
| openai/gpt-4o-mini | no-learning-equal-compute | 9/24 | 0.3750 | 3639 | 466 | 4105 | 0.000825 | 0 |
| deepseek/deepseek-chat | learning | 17/24 | 0.7083 | 3456 | 636 | 4092 | 0.001643 | 0 |
| deepseek/deepseek-chat | no-learning-equal-compute | 16/24 | 0.6667 | 3482 | 728 | 4210 | 0.001715 | 0 |

## Paired comparisons

| Model | Paired trials | z | 95% CI | z >= 1.96 | Prompt-token-equal trials | Exploratory matched z |
|---|---:|---:|---|---:|---:|---:|
| openai/gpt-4o-mini | 24 | 0.0000 | [-0.2083, 0.2083] | not cleared | 24/24 | 0.0000 (n=23) |
| deepseek/deepseek-chat | 24 | 0.5692 | [-0.0833, 0.2083] | not cleared | 7/24 | 0.5684 (n=22) |

**Decision:** NULL: no model cleared the pre-registered threshold

**API cost:** USD 0.00512138. Full ledger in `cost-ledger.jsonl`.

## Limitations

- One seed and 24 trials per arm, smaller than the original 72
- Fixed cognitive prefix, not per-trial adaptive state; no memory or evolution exercised
- Input tokens are tokenizer-matched but provider tokenisation can still differ; both counts are logged
- Completion tokens differ between arms; exact total-token equality is not claimed
- Completion-token-matched sensitivity conditions on a post-treatment variable and is exploratory only
- No sealed access, no second runtime, no promotion
- Review is agent-performed under explicit operator delegation, not independent human review
