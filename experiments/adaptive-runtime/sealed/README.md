# Sealed suite — protocol and provenance

**Status:** defined, agent-drafted, **reviewed under explicit operator delegation** (`../reviews/sealed-suite-senior-review.md`). `suite.reviewedBy` is set; the review is not an independent human review. A sealed determinism pilot is still required before any claim.

## Why the data is not in this repository

E3 and invariant 9 require that sealed data never enter diagnosis, proposal, navigation or termination. A file inside `C:\Ntox` is inside the agent's read roots, so convention alone cannot protect it. The actual tasks and verifier therefore live **outside the workspace**:

```
NTOX_SEALED_DIR (default) = C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed/
  suite.json      task prompts + inputs; NO expected answers
  verify.mjs      standalone verifier (Node builtins only)
  freeze.json     written once by `score.mjs freeze`; contains hash pins + token hash
  access-log.jsonl append-only access/scoring log
  scored/*.json   one report per freeze
```

Only this README and `score.mjs` are in the repo. Neither contains prompts, inputs or answers.

## Verifier provenance

| Property | Value |
|---|---|
| Author | Agent-drafted during Phase 0, 2026-11-27. **Not** an external benchmark and **not** a reproduction of any paper's result. |
| Human review | Required before use. Set `reviewedBy` in the external `suite.json` and independently recompute at least two expected values by hand. Until then `freeze` refuses. |
| Derivative work | None. `verify.mjs` imports only `node:fs` and `node:crypto`; no vendored code, no `src/` imports, no network. |
| Expected values | Not stored. Recomputed at score time from `task.input` by `verify.mjs`, in a fresh temp cwd with no access to the agent workspace. |
| Isolation | Out-of-process (`spawnSync`), fresh empty cwd per freeze, no shared environment with agent code. |
| Task provenance | Eight hand-constructed deterministic transformations (hash, canonical JSON, CSV sum, regex filter, topological order, base64 reverse, interval merge, date difference). Deliberately small and auditable; public benchmarks remain secondary. |
| Known limitation | Language-model solvability and task difficulty are unvalidated until the sealed pilot run. These tasks test careful deterministic manipulation, not general coding ability. Report that limitation, do not generalise from it. |

## Hash pins (verify before every freeze)

```
suite.json  sha256 6ff8d51c145c4ddd8c8701892725c881e9f147209e29b12ed0ed3a10ba414d01
verify.mjs  sha256 2dd63bc4ae10be8035c7a35025aa07ba2af8b779e69c51fcda07789cde56370c
```

`score.mjs freeze` records these pins together with the hash of the decisions file. `score.mjs score` re-hashes both files and **refuses** if either changed. `reviewedBy` changes the suite hash, so set it before freezing, then re-pin with the actual hash reported by `freeze` and update this README in a separate, reviewed commit.

## Task IDs (no content)

`seal-01` … `seal-08`. The public selection set lives at `../selection/suite.json` with IDs `sel-01` … `sel-08`: same eight task kinds, different inputs, different expected values. The two sets are disjoint by construction; the selection set is safe to use for diagnosis and proposals.

## Access protocol

```powershell
# 1. human reviews external suite, sets reviewedBy, and re-checks hashes
# 2. freeze decisions (token is held by the human, never stored in the repo)
$env:NTOX_SEAL_TOKEN = '<human-held secret>'
node experiments/adaptive-runtime/sealed/score.mjs freeze --decisions experiments/adaptive-runtime/preregistration-v1.md

# 3. read-only status (always logged)
node experiments/adaptive-runtime/sealed/score.mjs status

# 4. score exactly once, after all decisions are frozen
node experiments/adaptive-runtime/sealed/score.mjs score --answers <dir> --run-id <id>
```

A second `score` for the same freeze is refused. `freeze` refuses if a freeze already exists, if `reviewedBy` is null, or if the token is absent. Every success and refusal is appended to `access-log.jsonl`.

## Audit checklist for this suite

- [x] Selection and sealed sets are disjoint (different IDs and inputs).
- [x] Verifier runs out of process in a fresh cwd; no agent-code import.
- [x] Expected answers recomputed, never stored in the suite file.
- [x] Access and refusals logged.
- [x] Hash pins enforced at score time.
- [x] Review of task content and `reviewedBy` set — delegated senior-engineering review, `../reviews/sealed-suite-senior-review.md`.
- [ ] Determinism pilot scored twice with the same answers — **open** (first treatment run).
