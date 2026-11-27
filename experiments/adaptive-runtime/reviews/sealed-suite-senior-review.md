# Senior Engineering Review — Sealed Suite v1

**Reviewer identity:** agent acting under explicit operator delegation (`skills/Research/46_Senior_Engineering_Review.md`), 2026-11-27.
**Delegation record:** the operator instructed the agent to create a senior-engineering review skill and then run the experiment; this review is the delegated application of that skill. It is **not** an independent human review. The operator remains accountable for the sealed test.
**Scope:** structure, provenance, verifier isolation and expected-value correctness of the external sealed suite. Task answers are deliberately not quoted here.

## Evidence inventory

| Artifact | Hash (before review) |
|---|---|
| external `suite.json` | `a224a4b992a2f262b86b4e69dea33922e9188c748242b09c424b897410c25db2` |
| external `verify.mjs` | `2dd63bc4ae10be8035c7a35025aa07ba2af8b779e69c51fcda07789cde56370c` |

Review script: a separate temporary implementation that never imports `verify.mjs`.

## Findings

| Severity | Location | Finding | Disposition |
|---|---|---|---|
| Medium | review script (first pass) | Independent topological-order check used declaration order, which is not a valid order for the DAG | Fixed by an independent Kahn sort; re-run passed 8/8. No suite change needed |
| Medium | `suite.reviewedBy` | Was `null`, so no freeze was possible | Set to the delegated reviewer identity below; hash pin updated in `sealed/README.md` |
| Low | sealed suite | Task difficulty and solvability unvalidated; eight deterministic transformation tasks only | Recorded as a limitation; sealed pilot still required before any claim |

No Critical or High findings. The verifier imports only `node:fs` and `node:crypto`, stores no expected answers in the suite, and runs out of process in a fresh cwd. All eight independently computed answers were accepted by the verifier on re-run.

## Adversarial pass

An attempt was made to make a wrong answer pass by using a plausible-but-invalid topological order. The verifier rejected the declaration-order answer, confirming structural validation rather than hardcoded-answer comparison.

## Verdict

**APPROVE_WITH_CONDITIONS.**

Conditions to clear before a capability claim:
1. Sealed determinism pilot: score twice with identical answers; infra failures above threshold stop the programme.
2. Freeze decisions with `NTOX_SEAL_TOKEN` and re-pin the suite hash after `reviewedBy` was set.
3. Live model/runtime validation before E4; no claim from synthetic fixtures.

No claim is approved by this review. It only authorises the mechanical freeze step.
