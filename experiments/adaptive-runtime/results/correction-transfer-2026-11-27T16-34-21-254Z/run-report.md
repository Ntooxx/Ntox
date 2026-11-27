# v15 — Does a stored correction change a later answer?

**Run ID:** `correction-transfer-2026-11-27T16-34-21-254Z`
**Pre-registration:** `preregistration-v15-correction-transfer.md` (written before calls)
**Status:** Valid, but **confounded**. It supports "retrieval works", not "learning".

## Result

| Model | learning | control | paired learning − control |
|---|---:|---:|---|
| gpt-4o-mini | 8/8 | 0/8 | +1.000, degenerate paired z (sd = 0; harness reports 0), bootstrap CI [1, 1] — not a significant test |
| deepseek-chat | 7/8 | 0/8 | +0.875, z = 7.000, CI [0.625, 1] |

Validity: activation fired in 16/16 learning trials, 0 token mismatches, 0 infra failures. Cost **USD 0.00076266**.

## Why this is NOT a learning result

The correction text contained the **exact answer value** the probe asked for (e.g. "The deployment environment is orion-lighthouse..."). The model only had to copy the string from the injected context. The giant difference therefore shows that:

- `MistakeJournal` stores the correction,
- `beforeStep` retrieves and injects it as an authoritative section,
- the model uses injected context.

It does **not** show that the model generalized, applied a rule, or became better at anything beyond repeating a supplied fact. The equal-compute control matched token count but not *information* — the learning arm had the answer. v15 is plumbing evidence only; no capability claim follows. See `preregistration-v16-rule-transfer.md` and its run for the unconfounded test.
