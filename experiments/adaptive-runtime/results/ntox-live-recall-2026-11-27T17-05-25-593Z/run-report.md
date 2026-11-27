# Real NTOX agent — arbitrary-value recall from a correction

**Run ID:** `ntox-live-recall-2026-11-27T17-05-25-593Z`
**Harness:** `run-ntox-live-recall.mjs`, real `Agent.run`, `gpt-4o-mini` via OpenRouter.

Same design as `ntox-live-check-2026-11-27T17-06-07-978Z`, but the correction names an arbitrary value (e.g. "it is orion-lighthouse, not atlantis-7") and the later question asks for it with different wording.

| Result | Learning | Control | Corrections stored | Tokens |
|---|---:|---:|---:|---:|
| 4 scenarios | 4/4 | 0/4 | 4/4 | 10,364 |

**Confounded for generalisation:** the stored correction contains the exact answer, so the model only has to reproduce it. This demonstrates end-to-end that a real user correction is persisted and used by the running agent — not rule application or general learning. The rule version (`ntox-live-check-…`) is the unconfounded test.

Both runs required recreating the whole temp `NTOX_DIR` between arms to prevent the learning arm's persisted skills and other stores from leaking into the control.
