# Evaluator change log

## 2026-11-27 — sealed scorer answer filenames

- **File:** `sealed/score.mjs`
- **Change:** accept per-task answer files named `<taskId>.txt` / `<taskId>.json`, with legacy `answer.txt` / `answer.json` still accepted.
- **Reason:** the original scorer assumed a single answer filename, so it could not score an eight-task suite from one answer directory. This blocked the sealed confirmation step.
- **Timing:** changed before any freeze or sealed scoring in the current run. No run was in flight; no decision had been frozen.
- **Effect on evidence:** none of the task prompts, inputs, expected values, verifier logic, gates or thresholds changed. Hash pins in `sealed/README.md` were re-pinned after the senior review set `reviewedBy`.

## 2026-11-27 — senior engineering review skill

- Added `skills/Research/46_Senior_Engineering_Review.md` and indexed it in `skills/INDEX.md`.
- Applied it to the sealed suite under explicit operator delegation; artifact: `reviews/sealed-suite-senior-review.md`.
- The review is not an independent human review; it authorises the mechanical freeze step only.
