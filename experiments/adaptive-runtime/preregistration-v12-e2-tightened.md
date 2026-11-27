# Pre-registration v12 — E2 tightened equal-compute replication

**Status:** registered 2026-11-27 **before** any v12 API call or artifact write. Does not amend v1–v11. New run ID required.
**Code commit:** `4b1795700f760b70bbfe654b06f125f7da2a736d`.

## 1. What is being tightened

The executed E2 used a filler whose length matched the injected cognitive context by a whitespace-token estimate, while API-reported **total** tokens differed slightly between arms because model output length varied. This replication makes the **input** match exact at tokenizer level, logs input and output tokens separately, and adds a declared output-length sensitivity analysis. It does not claim that total API tokens can be made exactly equal when the model chooses its own output length.

## 2. Design (binding)

| Item | Frozen value |
|---|---|
| Suite | `selection/suite.json` (`sel-01`…`sel-08`) only. No sealed access |
| Models | `openai/gpt-4o-mini`, `deepseek/deepseek-chat` |
| Attempts / seeds | 3 attempts per task, 1 seed (11). Deviation from the original 3 seeds is declared: n = 24 trials per arm per model |
| Arms | `learning`: fixed cognitive-context prefix injected. `no-learning-equal-compute`: no cognitive prefix, replaced by neutral filler |
| Cognitive prefix | Generated once with `createCognitiveLayer` using the same flags as the executed E2 (`cognitionEnabled: true`, `strategyEnabled: true`, all store flags false) |
| Filler | Exact `gpt-tokenizer` token count of the cognitive prefix, built from that many single-token `neutral` words. Verified by re-counting before any call |
| Sampling | temperature 0.2, seed 11 + attempt, `max_tokens` 256, identical in both arms |
| Verification | Out-of-process `verify.mjs` against the selection suite; infra failures counted in the denominator |
| Primary comparison | Per model: paired pass@1 (`learning − no-learning-equal-compute`), paired z and 95% bootstrap percentile CI (seed 1337, 2000 resamples) |
| Secondary | Absolute rates, API-reported prompt tokens and completion tokens per call, cost per call, infra failures |
| Input-token equality check | Reported as the number of trials per arm whose prompt-token counts match exactly; the expectation is exact equality because the filler is tokenizer-matched |
| Output-token confound | Completion-token counts are reported per arm; exact total-token equality is **not** claimed |
| Exploratory sensitivity | Pair by (task, attempt); retain pairs whose completion-token counts differ by ≤ 10. Report the paired z on that subset separately and never as primary |
| Claim threshold | z ≥ 1.96 and same sign on both models; otherwise observation only |
| Cost | Logged per call with a running total; no capability claim |

## 3. Decision rules

- If neither model clears z ≥ 1.96: report null with absolute rates, paired z, CI, input/output token split and cost.
- If one clears: single-model observation only.
- If both clear with the same sign: paired selection-set observation; still no capability claim until replicated on a sealed suite and reviewed.
- A negative difference with CI excluding 0 is reported as an observed degradation on that model.

## 4. Limitations

- One seed, K=3 attempts, 24 trials per arm; smaller than the original 72 per arm.
- The cognitive prefix is fixed and generated once, not a per-trial adaptive state; no memory or evolution is exercised.
- Input tokens can still vary slightly if the provider's tokenizer differs from `gpt-tokenizer`; both API-reported counts are logged.
- Completion-token-matched sensitivity is exploratory and conditions on a post-treatment variable; it cannot establish a causal effect.
- No sealed access, no second runtime, no promotion.
- Review is agent-performed under explicit operator delegation, not independent human review.

## 5. What this does not claim

No claim that cognition, learning, memory, harness evolution or branching improves performance. The deliverable is a tightened-control paired observation on two named models.
