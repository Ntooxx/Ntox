# Paired sealed baseline — paired-sealed-2026-11-27T11-18-23-675Z

**Commit:** 46d423fd1218c7df288f6c51be2c4ef6491708bb · **Decisions:** preregistration-v5-paired-sealed.md (`5b5f8aa9969ddf45af06e67f9f5b9397880439fc7b3198e803e2f73276d63c24`)

**Suite hash:** `6ff8d51c145c4ddd8c8701892725c881e9f147209e29b12ed0ed3a10ba414d01` · **Verifier hash:** `2dd63bc4ae10be8035c7a35025aa07ba2af8b779e69c51fcda07789cde56370c` · **Reviewed by:** operator-authorized senior-engineering-review skill, 2026-11-27

## Absolute cell results

| Model | Arm | Freeze | Passed / total | Infra failures |
|---|---|---|---:|---:|
| inclusionai/lingsante-3.1-air-vl | kernel-only | seal-61a7a7fb | 4/8 | 0 |
| inclusionai/lingsante-3.1-air-vl | cognitive | seal-e311e3c1 | 3/8 | 0 |
| deepseek/deepseek-chat | kernel-only | seal-2f30b085 | 6/8 | 0 |
| deepseek/deepseek-chat | cognitive | seal-ce5f8123 | 6/8 | 0 |

## Paired comparisons (cognitive − kernel-only)

| Model | Kernel passed | Cognitive passed | Paired tasks | Mean difference | Paired z | 95% CI | z ≥ 1.96 |
|---|---:|---:|---:|---:|---:|---|---|
| inclusionai/lingsante-3.1-air-vl | 4/8 | 3/8 | 8 | -0.1250 | -1.0000 | [-0.3750, 0.0000] | not cleared |
| deepseek/deepseek-chat | 6/8 | 6/8 | 8 | 0.0000 | 0.0000 | [0.0000, 0.0000] | not cleared |

**Decision:** NULL: no model cleared the pre-registered paired threshold on the sealed suite

**API cost:** USD 0.00185266 across 32 calls. Per-call entries are in `cost-ledger.jsonl`.

## Interpretation

These are paired sealed observations on two named models, not a capability claim. The selection z values that motivated the models did not clear 1.96. No promotion, cross-runtime transfer or generalisation follows from this run.

## Limitations

- Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty
- K=1 per task, unlike the K=3 selection design
- The cognitive context is one fixed prefix, not per-task adaptive state
- Output token totals can differ between arms; latency and memory not analysed
- Senior review is agent-performed under explicit operator delegation, not independent human review
- No second runtime: no DSH/Kilo CLI binary was available
