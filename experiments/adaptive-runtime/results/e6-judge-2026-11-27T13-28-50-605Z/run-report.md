# E6 attribution fidelity with model judge — e6-judge-2026-11-27T13-28-50-605Z

**Judge:** openai/gpt-4o-mini (model-judge, delegated; not independent human). **Sealed access:** 0.

**Superseded run:** `e6-judge-2026-11-27T13-28-28-313Z` used a parser stricter than the pre-registered "ignore other text" rule, so only 1/6 judge responses parsed. Superseded; not cited.

**Confound:** the ablation ranking is largely determined by which step failed, and the judge saw the success/failure labels. The high correlation may reflect that visible pattern rather than counterfactual faithfulness in a stronger sense.

## Aggregate

Usable traces: 6/6. Judge mean rank correlation 0.9000; random -0.2000; heuristic 0.6667. Top-1: judge 5, random 0, heuristic 5.

**Decision:** MODEL-JUDGE OBSERVATION: judge correlation exceeded random and heuristic on these six synthetic traces; no capability claim

**API cost:** USD 0.00013770 across 6 judge calls.

## Per-trace rankings

| Trace | Ablation ranking | Judge ranking | Judge r | Random r | Heuristic r |
|---|---|---|---:|---:|---:|
| e6-trace-1 | strategy > memory > theories > mistakes > procedures | strategy > memory > theories > mistakes > procedures | 1.0000 | -0.3000 | 1.0000 |
| e6-trace-2 | memory > theories > mistakes > procedures > strategy | memory > theories > mistakes > procedures > strategy | 1.0000 | 0.7000 | 0.0000 |
| e6-trace-3 | strategy > theories > mistakes > procedures > memory | strategy > theories > mistakes > procedures > memory | 1.0000 | -0.5000 | 0.4000 |
| e6-trace-4 | strategy > memory > mistakes > procedures > theories | memory > mistakes > procedures > strategy > theories | 0.4000 | -0.2000 | 0.7000 |
| e6-trace-5 | strategy > memory > theories > procedures > mistakes | strategy > memory > theories > procedures > mistakes | 1.0000 | -0.6000 | 0.9000 |
| e6-trace-6 | strategy > memory > theories > mistakes > procedures | strategy > memory > theories > mistakes > procedures | 1.0000 | -0.3000 | 1.0000 |

## Limitations

- Traces are locally generated with synthetic success/failure patterns, not live model behaviour
- Judge is a model under operator delegation, not an independent human
- Ablation is on recorded traces; no tool is re-executed
- Outcome is tool-success fraction, not task pass rate; six traces is a small sample
- Model-judge rankings can reflect priors about tool names rather than trace evidence
- No cross-runtime result
