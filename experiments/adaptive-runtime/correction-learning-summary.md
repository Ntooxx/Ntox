# Can NTOX learn from a conversation with a closed LLM? — evidence summary

**Date:** 2026-11-27
**Scope:** product-behavior question, not a capability claim. Two cheap-model tests, pre-registered before calls.

---

## Short answer

With a closed LLM, NTOX cannot change the model's weights. What it **can** do is store a user correction and inject it into a later task. The new evidence shows this is not just storage: a correction stated as a **rule** changes the answer on a later, new case, even when the correction does not contain the answer.

The permitted description is **in-context rule use from stored memory** — not training, not general intelligence, and not a capability label.

## Evidence

| Test | Result | Interpretation |
|---|---|---|
| v15 — correction contains the exact answer | learning 8/8 and 7/8 vs control 0/8 | **Confounded.** The result is consistent with the store → retrieve → inject path working; the model only copied a supplied value. Not in-context rule use |
| v16 — correction states a rule, answer not included | learning 8/8 and 8/8 vs control 2/8 and 3/8; paired z +4.5826 and +3.4157, CIs exclude 0; cost USD 0.00079722 | **Positive.** The stored rule changed behaviour on a new case in both models |

Both tests: `gpt-4o-mini` and `deepseek-chat`, 8 scenarios, seed 11, one attempt, exact tokenizer-matched neutral control, activation beacon verified, 0 infra failures.

## What this means for the user's question

- **"Can it learn from those conversations?"** — it can persist a correction and use it later, including applying a rule to a case it has not seen. That is **in-context rule use from stored memory**: behaviour changes, weights do not.
- **"Is it training?"** — no. The closed model is unchanged. If the stored rule is not retrieved, nothing was learned.
- **"Does it make NTOX generally better?"** — not established. Earlier strict tests found no benefit on tasks that did not need the stored memory; these tests find benefit on tasks that specifically require the rule. Memory helps when the task needs the memory.

## Limitations

Synthetic, deterministic scenarios; eight cases; one seed; two named cheap models; simple unambiguous rules. Control matched **injected prefix tokens**, not provider total tokens (1–2 token drift) and not instruction/information content. Some probes were solvable from common defaults without the rule (see v16 report), so the per-scenario "requires the rule" claim is narrowed. One empty-response retry occurred and is disclosed in the v16 report. No sealed suite, no independent human evaluation, no cross-runtime test, no capability label. A product claim would require replication on real user corrections and more scenarios.

## Artifacts

- `preregistration-v15-correction-transfer.md`, `results/correction-transfer-2026-11-27T16-34-21-254Z/`
- `preregistration-v16-rule-transfer.md`, `results/rule-transfer-2026-11-27T16-36-09-499Z/`
- Delegated review: `reviews/correction-rule-transfer-senior-review.md`
