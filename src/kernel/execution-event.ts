/**
 * Stable Phase 1 schema for the durable execution log.
 *
 * This is the only definition of ExecutionEvent. `src/cognition/layer.ts` and
 * `harness/ntox-harness/src/bridge.ts` import and re-export it so both seams
 * speak the same language. The schema is deliberately JSON-only and has no
 * imports from the runtime, so it can be replayed without loading agent code.
 */

export type ExecutionEventKind =
  "beforeStep" | "afterTool" | "afterTurn" | "procedureCandidate" | "policyDecision" | "modelCall";

export interface PolicyDecisionAnnotation {
  tool?: string;
  allowed: boolean;
  reason: string;
  path?: string;
}

export interface EventAttribution {
  /** Durable memory items active at this step. */
  memoryIds: string[];
  /** Verified procedure IDs injected or proposed at this step. */
  procedureIds: string[];
  /** Scored playbook bullet IDs actually injected at this step (activation beacon). */
  playbookIds: string[];
  /** Predictions (Alive/mind) active at this step, supplied by the caller. */
  predictionIds: string[];
  /** Policy decision event step indices active at this step. */
  policyDecisionIds: number[];
  /** Cognitive context sections actually injected. */
  activeSections: string[];
  /** afterTool event step indices consumed by this step. */
  toolResultSequences: number[];
}

export interface ExecutionEventInput {
  runId: string;
  turnId?: string;
  kind: ExecutionEventKind;
  payload: Record<string, unknown>;
  policyDecision?: PolicyDecisionAnnotation;
  modelCallIds?: string[];
  attribution?: Partial<EventAttribution>;
}

export interface ExecutionEvent extends ExecutionEventInput {
  /** Monotonic index assigned by the store; the `fromStep` of replay(). */
  stepIndex: number;
  /** ISO timestamp assigned once at append time; preserved verbatim on replay. */
  recordedAt: string;
  /** Hash of the preceding entry; "0"*64 for the first entry. */
  prevHash: string;
  /** SHA-256 of the canonical JSON of this event without this field. */
  hash: string;
}

export const GENESIS_HASH = "0".repeat(64);

export function emptyAttribution(): EventAttribution {
  return {
    memoryIds: [],
    procedureIds: [],
    playbookIds: [],
    predictionIds: [],
    policyDecisionIds: [],
    activeSections: [],
    toolResultSequences: [],
  };
}

/** Deterministic object key ordering so a replayed event hashes identically. */
export function canonicalJson(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const object = value as Record<string, unknown>;
  const keys = Object.keys(object)
    .filter((key) => object[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`).join(",")}}`;
}
