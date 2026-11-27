# Real NTOX agent — correction rule applied to a new case

**Run ID:** `ntox-live-check-2026-11-27T17-06-07-978Z`
**Model:** `openai/gpt-4o-mini` via OpenRouter (cheap)
**Harness:** `run-ntox-live-check.mjs` — the real `Agent.run` loop, real prompt-build correction path, real `MistakeJournal`, real skill/theory stores.

## What was done

For each of four scenarios, a fresh isolated `NTOX_DIR` was used:

1. Turn 1: ask a question where the convention is unknown (e.g. "what is 10:00 UTC in local time?").
2. Turn 2 (learning arm only): a natural user correction — *"No, that's not right. Regarding our timezone offset, our timezone offset is UTC+2, not UTC+5. Please remember that."*
3. Turn 3: a **different** question requiring the rule (14:00 UTC → 16:00).
4. Control arm: identical turns 1 and 3, with *"Okay, noted. Continue."* instead of the correction.

The correction never contained the probe answer. The entire `NTOX_DIR` was recreated between arms — see the leakage note below.

## Result

| Scenario | Expected | Learning arm | Control arm |
|---|---|---|---|
| timezone offset | 16:00 | 16:00 ✅ | HH:MM ❌ |
| conversion factor | 27 | 27 ✅ | 9 ❌ |
| sort order | 8,5,2 | 8,5,2 ✅ | 2,5,8 ❌ |
| date format | 2027-03-20 | 2027-03-20 ✅ | 20/03/2027 ❌ |

- **Learning 4/4, control 0/4**, corrections stored 4/4.
- Total tokens across all 24 agent turns: **9,596**. No USD cost field is exposed by this harness; only tokens are claimed.

**Statistics caveat:** all four paired differences are +1, so the sample standard deviation is 0. The paired z is therefore degenerate (harness convention reports 0) and the bootstrap CI collapses to [1, 1]. This is **perfect separation in n = 4**, not a significant test. Treat it as a clean end-to-end demonstration, not powered evidence.

## Important finding: correction leakage between arms

The first two attempts at this check showed control passing with the exact arbitrary answers. Cause: NTOX does not only store a correction in `MistakeJournal` — it also **authors a skill** from the correction and persists it under `NTOX_DIR`, where later agents load it. Clearing only `skills/` was insufficient; corrections also reach other persisted stores. Recreating the whole temp `NTOX_DIR` between arms fixed it.

This is itself evidence that the real product has multiple correction-persistence paths, not just retrieval of a single note.

## Interpretation

Shows: in the real running agent, a user correction is stored and changes the answer to a later, different question; the control, with the same conversation structure but no correction, fails all four. The permitted description is **in-context rule use from stored memory** — weights do not change.

Does not show: general learning, capability, or transfer. Four scenarios, one model, one seed; controls fail partly because they fall back to common defaults (HH:MM, ascending sort, DD/MM/YYYY).
