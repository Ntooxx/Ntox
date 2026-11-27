import type { ExecutionEvent } from "../kernel/execution-event.js";
import type { EventLogReader } from "../kernel/event-log.js";

/**
 * Counterfactual attribution for NTOX-native traces. It uses Phase 1 replay from
 * the recorded predecessor, removes one annotated step, and measures the outcome
 * delta on the recorded trace. No tool is re-executed: on a runtime that cannot
 * replay, attribution is reported as unavailable rather than guessed.
 */

export interface AttributionResult {
  available: boolean;
  runId: string;
  ablatedStepIndex: number | null;
  outcomeFull: number;
  outcomeAblated: number | null;
  delta: number | null;
  reason: string;
}

export interface FidelityResult {
  rankCorrelation: number;
  top1Agreement: boolean;
  commonItems: number;
  available: boolean;
  reason: string;
}

export function outcomeFromEvents(events: ExecutionEvent[]): number {
  const tools = events.filter((event) => event.kind === "afterTool");
  if (tools.length > 0) {
    return tools.filter((event) => event.payload.success === true).length / tools.length;
  }
  const turn = events.find((event) => event.kind === "afterTurn");
  const objective = turn?.payload.objective;
  return typeof objective === "number" && Number.isFinite(objective) ? objective : 0;
}

export async function counterfactualAttribution(
  reader: EventLogReader,
  runId: string,
  stepIndex: number,
  options: { replayAvailable: boolean } = { replayAvailable: true },
): Promise<AttributionResult> {
  if (!options.replayAvailable) {
    return {
      available: false,
      runId,
      ablatedStepIndex: null,
      outcomeFull: 0,
      outcomeAblated: null,
      delta: null,
      reason: "counterfactual attribution unavailable: runtime does not support replay",
    };
  }
  const all = reader.events(0).filter((event) => event.runId === runId);
  const target = all.find((event) => event.stepIndex === stepIndex);
  if (!target) {
    return {
      available: false,
      runId,
      ablatedStepIndex: stepIndex,
      outcomeFull: outcomeFromEvents(all),
      outcomeAblated: null,
      delta: null,
      reason: "counterfactual attribution unavailable: step not found in trace",
    };
  }
  const before = all.filter((event) => event.stepIndex < stepIndex);
  const after: ExecutionEvent[] = [];
  for await (const event of reader.replay(stepIndex + 1)) {
    if (event.runId === runId) after.push(event);
  }
  const outcomeFull = outcomeFromEvents(all);
  const outcomeAblated = outcomeFromEvents([...before, ...after]);
  return {
    available: true,
    runId,
    ablatedStepIndex: stepIndex,
    outcomeFull,
    outcomeAblated,
    delta: outcomeFull - outcomeAblated,
    reason: "recorded-trace ablation from replayed predecessor; no side effects re-executed",
  };
}

function ranks(items: string[]): Map<string, number> {
  const result = new Map<string, number>();
  for (let index = 0; index < items.length; index++) {
    if (!result.has(items[index])) result.set(items[index], index + 1);
  }
  return result;
}

function pearson(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  const mx = xs.reduce((sum, value) => sum + value, 0) / n;
  const my = ys.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let denomX = 0;
  let denomY = 0;
  for (let index = 0; index < n; index++) {
    numerator += (xs[index] - mx) * (ys[index] - my);
    denomX += (xs[index] - mx) ** 2;
    denomY += (ys[index] - my) ** 2;
  }
  return denomX === 0 || denomY === 0 ? 0 : numerator / Math.sqrt(denomX * denomY);
}

/** Compare an engine ranking with an independent judge's ranking. */
export function attributionFidelity(ranked: string[], judged: string[]): FidelityResult {
  const a = ranks(ranked);
  const b = ranks(judged);
  const common = [...a.keys()].filter((item) => b.has(item));
  if (common.length < 2) {
    return {
      rankCorrelation: 0,
      top1Agreement: ranked[0] === judged[0],
      commonItems: common.length,
      available: false,
      reason: "fewer than two common items",
    };
  }
  const correlation = pearson(
    common.map((item) => a.get(item)!),
    common.map((item) => b.get(item)!),
  );
  return {
    rankCorrelation: correlation,
    top1Agreement: (ranked[0] ?? "") === (judged[0] ?? ""),
    commonItems: common.length,
    available: true,
    reason: "Spearman rank correlation against an independent judge",
  };
}
