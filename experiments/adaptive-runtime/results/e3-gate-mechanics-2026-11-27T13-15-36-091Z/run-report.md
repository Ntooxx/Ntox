# E3/E8 gate mechanics — e3-gate-mechanics-2026-11-27T13-15-36-091Z

**Decision:** MECHANICS PASS: inert candidate rejected on real data; synthetic promotion and rollback verified

## Track A — real-data rejection (G2)

| Source | Model | Baseline | Treatment | Adopted | Gates | Reason |
|---|---|---:|---:|---|---|---|
| v5-paired-sealed | inclusionai/lingsante-3.1-air-vl | 4/8 | 4/8 | false | {"validity":true,"activation":false,"significance":false} | activation gate: mechanism beacon never fired; raw mean difference is not credited |
| v5-paired-sealed | inclusionai/lingsante-3.1-air-vl | 3/8 | 3/8 | false | {"validity":true,"activation":false,"significance":false} | activation gate: mechanism beacon never fired; raw mean difference is not credited |
| v5-paired-sealed | deepseek/deepseek-chat | 6/8 | 6/8 | false | {"validity":true,"activation":false,"significance":false} | activation gate: mechanism beacon never fired; raw mean difference is not credited |
| v5-paired-sealed | deepseek/deepseek-chat | 6/8 | 6/8 | false | {"validity":true,"activation":false,"significance":false} | activation gate: mechanism beacon never fired; raw mean difference is not credited |
| v9-e7-valid | deepseek/deepseek-chat | 6/8 | 6/8 | false | {"validity":true,"activation":false,"significance":false} | activation gate: mechanism beacon never fired; raw mean difference is not credited |
| v9-e7-valid | deepseek/deepseek-chat | 6/8 | 6/8 | false | {"validity":true,"activation":false,"significance":false} | activation gate: mechanism beacon never fired; raw mean difference is not credited |
| v9-e7-valid | openai/gpt-4o-mini | 3/8 | 3/8 | false | {"validity":true,"activation":false,"significance":false} | activation gate: mechanism beacon never fired; raw mean difference is not credited |
| v9-e7-valid | openai/gpt-4o-mini | 2/8 | 2/8 | false | {"validity":true,"activation":false,"significance":false} | activation gate: mechanism beacon never fired; raw mean difference is not credited |

Pass: true. No new API call; no sealed access.

## Track B — synthetic pipeline (G3/G4 machinery)

Synthetic credit adopted: true; gates {"validity":true,"activation":true,"significance":true}; z 2.6457513110645907; failure gain 1; retained drift 0; margin 1.

Evolution verdict: accepted; accepted 2; signatures valid true; rollback ok true; violations 0.

**This track is synthetic. It is not a sealed result, not a promotion, and not evidence that harness evolution improves anything.**

## Limitations

- Track A cannot test significance or Two-Gate rejection without a fabricated activation beacon
- Track B uses synthetic trials and a synthetic sealed-like object
- No real candidate was promoted and no threshold was changed
- Review is agent-performed under explicit operator delegation, not independent human review
