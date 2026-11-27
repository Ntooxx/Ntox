# E6 attribution fidelity with model judge — e6-judge-2026-11-27T13-28-28-313Z

**Judge:** openai/gpt-4o-mini (model-judge, delegated; not independent human). **Sealed access:** 0.

## Aggregate

Usable traces: 1/6. Judge mean rank correlation 1.0000; random 0.7000; heuristic 0.0000. Top-1: judge 1, random 0, heuristic 0.

**Decision:** INVALID: fewer than 4 of 6 traces yielded usable judge fidelity; no fidelity statement

**API cost:** USD 0.00014070 across 6 judge calls.

## Per-trace rankings

| Trace | Ablation ranking | Judge ranking | Judge r | Random r | Heuristic r |
|---|---|---|---:|---:|---:|
| e6-trace-1 | strategy > memory > theories > mistakes > procedures | (unparseable) | 0.0000 | -0.3000 | 1.0000 |
| e6-trace-2 | memory > theories > mistakes > procedures > strategy | memory > theories > mistakes > procedures > strategy | 1.0000 | 0.7000 | 0.0000 |
| e6-trace-3 | strategy > theories > mistakes > procedures > memory | (unparseable) | 0.0000 | -0.5000 | 0.4000 |
| e6-trace-4 | strategy > memory > mistakes > procedures > theories | (unparseable) | 0.0000 | -0.2000 | 0.7000 |
| e6-trace-5 | strategy > memory > theories > procedures > mistakes | (unparseable) | 0.0000 | -0.6000 | 0.9000 |
| e6-trace-6 | strategy > memory > theories > mistakes > procedures | (unparseable) | 0.0000 | -0.3000 | 1.0000 |

## Limitations

- Traces are locally generated with synthetic success/failure patterns, not live model behaviour
- Judge is a model under operator delegation, not an independent human
- Ablation is on recorded traces; no tool is re-executed
- Outcome is tool-success fraction, not task pass rate; six traces is a small sample
- Model-judge rankings can reflect priors about tool names rather than trace evidence
- No cross-runtime result
