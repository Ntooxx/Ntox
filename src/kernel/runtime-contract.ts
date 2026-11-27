import type { EventAttribution, ExecutionEvent, PolicyDecisionAnnotation } from "./execution-event.js";

/**
 * Phase 2 execution contract. Types only — no runtime imports, no engine code.
 * An adapter is never the product identity; it only translates engine lifecycle
 * events into the shared durable event schema and applies the shared policy gate.
 */

export interface Task {
  id: string;
  prompt: string;
  input?: Record<string, unknown>;
}

export interface Budget {
  maxSteps: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface RunHandle {
  runId: string;
  taskId: string;
  startedAt: string;
}

export interface RuntimeCapabilities {
  /** True only when the adapter can replay from its own durable log. */
  replay: boolean;
  snapshot: boolean;
  hooks: boolean;
  isolation: "none" | "process" | "container";
  policyEnforced: boolean;
  /** False when no live engine binary was available for validation. */
  liveDriverValidated: boolean;
}

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface PolicyVerdict {
  allowed: boolean;
  reason: string;
}

/** Injected by the host; the contract itself never imports PolicyRuntime. */
export type ToolCallPolicy = (call: ToolCall) => Promise<PolicyVerdict>;

/** A normalized lifecycle step emitted by any engine. */
export interface EngineStep {
  kind: "beforeStep" | "afterTool" | "afterTurn" | "modelCall" | "procedureCandidate";
  turnId?: string;
  sessionId: string;
  userMessage?: string;
  toolName?: string;
  success?: boolean;
  error?: string;
  assistantResponse?: string;
  toolCall?: ToolCall;
  modelCallIds?: string[];
  policyDecision?: PolicyDecisionAnnotation;
  attribution?: Partial<EventAttribution>;
}

export interface ExecutionRuntime {
  readonly id: string;
  readonly version: string;
  start(task: Task, budget: Budget): RunHandle;
  stream(run: RunHandle): AsyncIterable<ExecutionEvent>;
  replay?(run: RunHandle, fromStep: number): AsyncIterable<ExecutionEvent>;
  cancel(run: RunHandle): Promise<void>;
  capabilities(): RuntimeCapabilities;
  /** Engine-facing ingestion point used by wrappers (e.g. the Cordis plugin). */
  observe(runId: string, step: EngineStep): void;
  complete(runId: string): void;
}

export function createRunHandle(task: Task, runId?: string): RunHandle {
  return {
    runId: runId ?? `run_${task.id}_${Date.now().toString(36)}`,
    taskId: task.id,
    startedAt: new Date().toISOString(),
  };
}

export function withinBudget(budget: Budget, steps: number): boolean {
  return steps < Math.max(1, budget.maxSteps);
}
