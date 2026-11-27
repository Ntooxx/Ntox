# Quarantined experiment code

## `phase2-run.ts` → `phase2-run.ts.quarantined`

Quarantined during adaptive-runtime Phase 0 (2026-11-27).

- **Reason:** it imports `../../src/arena/runner.js` and `../../src/arena/adapters/ntox.js`; neither exists in this repository. The file could never execute, so any report derived from it is not evidence.
- **Not deleted:** it is kept as a record of the experiment that was attempted, per E11 (rejections are first-class results).
- **Driver:** `phase2-driver.mjs` now exits with code 2 and an explicit message while the runner is quarantined. It does not overwrite prior reports.
- **Re-admission condition:** either restore a real arena implementation with tests, or rewrite the runner against `src/evaluation/runner.ts`. Both require a new experiment ID and a fresh baseline command record.

No conclusion about cognition, memory, or harness quality is drawn from this experiment.
