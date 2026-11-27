# Pre-registration v11 — E6 counterfactual attribution fidelity with a model judge

**Status:** registered 2026-11-27 **before** any judge call or artifact write. No sealed access, no promotion.
**Code commit:** `d0d66f6e1da69a62657e0398f5795717c731938f`.

## 1. What is being tested

Registered E6 asks whether counterfactual attribution is faithful: compare an attribution ranking with an ablation-derived effect, with random and heuristic controls. Here:

- **Ablation-derived ranking (comparison target):** for each recorded trace, `counterfactualAttribution` ablates one step from its replayed predecessor and measures the outcome delta. Steps are ranked by delta, descending. No tool is re-executed.
- **Attribution under test:** a second model acting as judge, given only the step names, their success/failure and the final outcome — never the deltas — ranks steps by expected contribution.
- **Controls:** a seeded random ranking and a heuristic ranking by order of appearance.
- **Metric:** `attributionFidelity` (Spearman rank correlation, top-1 agreement, common-item count) for each ranking against the ablation-derived ranking.

**The judge is a model, not an independent human.** Every artifact records it as model-judge under operator delegation. This is a declared deviation from the registered "independent judge"; no attribution-faithfulness claim follows from a model judge alone.

## 2. Design (binding)

| Item | Frozen value |
|---|---|
| Traces | 6 deterministic, locally generated event logs in a temp directory. Each has `beforeStep` (annotated active sections), 5 `afterTool` steps named `strategy`, `memory`, `theories`, `mistakes`, `procedures`, and `afterTurn` with a numeric objective |
| Outcome function | `outcomeFromEvents`: fraction of successful `afterTool` steps. No other outcome is used |
| Ablation | `counterfactualAttribution(reader, runId, stepIndex)` for each of the 5 tool steps; ranking by `delta` descending, ties broken by step order |
| Judge model | `openai/gpt-4o-mini` (a model not used as an answer model in the paired sealed runs) |
| Judge prompt | Fixed text written in the runner, frozen before any call: step names with success/failure and final outcome; ask for step names one per line, most contributing first. No deltas, no hints |
| Judge sampling | temperature 0, seed 101, `max_tokens` 128; 1 call per trace, 6 calls total |
| Parse rule | Read lines in order, keep the first occurrence of each known step name; ignore other text |
| Random control | `mulberry32` seeded 1337, one Fisher–Yates shuffle per trace |
| Heuristic control | Order of appearance of tool steps in the trace |
| Aggregate | Mean rank correlation across traces; top-1 agreement counts; number of traces with usable fidelity |
| API cost | Logged per judge call in a running ledger; no other model calls |
| Infra failures | A failed or unparseable judge call is counted in the denominator and logged; never silently dropped |

## 3. Decision rules

- If the judge's mean rank correlation does not exceed both controls, report "attribution no better than heuristic" and keep the heuristic; do not claim faithfulness.
- If it exceeds both, report it as a model-judge observation on these six synthetic traces only; no generalisation, no capability claim, and no upgrade to independent-human status.
- If fewer than 4 of 6 traces yield usable fidelity, report the run as invalid and make no fidelity statement.
- No sealed score, no promotion, no threshold change.

## 4. Limitations that must appear in any report citing this run

- The traces are locally generated with synthetic success/failure patterns; they are not live model behaviour.
- The judge is a model under operator delegation, not an independent human.
- The ablation is on recorded traces: no tool is re-executed, so it is a counterfactual over the log, not a fresh intervention.
- Outcome is tool-success fraction, not task pass rate; six traces is a small sample.
- Model-judge correlations can reflect the judge's priors about tool names rather than trace evidence.
- No cross-runtime result; no DSH/Kilo CLI is wired to this experiment.

## 5. What this does not claim

No claim that counterfactual attribution is faithful, that any mechanism improves outcomes, or any E1–E5/E7–E8 result. The deliverable is a fidelity observation with explicit controls and caveats.
