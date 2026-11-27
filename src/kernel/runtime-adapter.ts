import { emptyAttribution, type ExecutionEvent } from "./execution-event.js";
import type { EventLogReader, EventLogWriter } from "./event-log.js";
import {
  createRunHandle,
  type Budget,
  type EngineStep,
  type ExecutionRuntime,
  type PolicyVerdict,
  type RunHandle,
  type RuntimeCapabilities,
  type Task,
  type ToolCallPolicy,
} from "./runtime-contract.js";

interface RunQueue {
  items: EngineStep[];
  done: boolean;
  waiters: Array<() => void>;
  budget: Budget;
  steps: number;
}

export interface AdapterOptions {
  id: string;
  version: string;
  capabilities: RuntimeCapabilities;
  eventLog: EventLogWriter;
  policy: ToolCallPolicy;
  /** Only supplied when the engine can genuinely replay its own trace. */
  replayReader?: EventLogReader;
}

function wake(queue: RunQueue): void {
  const waiters = queue.waiters.splice(0);
  for (const resolve of waiters) resolve();
}

/**
 * Shared lifecycle-to-event translation. Every adapter uses this class, so
 * event shapes and policy decisions are comparable by construction rather than
 * by convention. The class never imports an engine or a policy implementation.
 */
export class EventStreamRuntime implements ExecutionRuntime {
  readonly id: string;
  readonly version: string;
  private readonly options: AdapterOptions;
  private readonly runs = new Map<string, RunQueue>();

  constructor(options: AdapterOptions) {
    this.id = options.id;
    this.version = options.version;
    this.options = options;
  }

  private queue(runId: string): RunQueue {
    let queue = this.runs.get(runId);
    if (!queue) {
      queue = { items: [], done: false, waiters: [], budget: { maxSteps: Number.MAX_SAFE_INTEGER }, steps: 0 };
      this.runs.set(runId, queue);
    }
    return queue;
  }

  start(task: Task, budget: Budget): RunHandle {
    const handle = createRunHandle(task);
    this.runs.set(handle.runId, { items: [], done: false, waiters: [], budget, steps: 0 });
    return handle;
  }

  observe(runId: string, step: EngineStep): void {
    const queue = this.queue(runId);
    queue.items.push(step);
    wake(queue);
  }

  complete(runId: string): void {
    const queue = this.queue(runId);
    queue.done = true;
    wake(queue);
  }

  async *stream(run: RunHandle): AsyncIterable<ExecutionEvent> {
    const queue = this.queue(run.runId);
    for (;;) {
      if (queue.items.length === 0) {
        if (queue.done) return;
        await new Promise<void>((resolve) => queue.waiters.push(resolve));
        continue;
      }
      if (queue.steps >= Math.max(1, queue.budget.maxSteps)) {
        queue.items.length = 0;
        queue.done = true;
        wake(queue);
        return;
      }
      const step = queue.items.shift()!;
      yield await this.record(run.runId, step);
    }
  }

  private async record(runId: string, step: EngineStep): Promise<ExecutionEvent> {
    let verdict: PolicyVerdict | undefined;
    let success = step.success;
    let error = step.error;
    if (step.toolCall) {
      verdict = await this.options.policy(step.toolCall);
      if (!verdict.allowed) {
        success = false;
        error = `POLICY_DENIED: ${verdict.reason}`;
      }
    }
    return this.build(runId, step, { success, error, policyVerdict: verdict });
  }

  private build(
    runId: string,
    step: EngineStep,
    resolved: { success?: boolean; error?: string; policyVerdict?: PolicyVerdict },
  ): ExecutionEvent {
    const policyDecision =
      resolved.policyVerdict !== undefined
        ? { tool: step.toolCall?.name, allowed: resolved.policyVerdict.allowed, reason: resolved.policyVerdict.reason }
        : step.policyDecision;
    return this.options.eventLog.append({
      runId,
      ...(step.turnId === undefined ? {} : { turnId: step.turnId }),
      kind: step.kind,
      payload: {
        sessionId: step.sessionId,
        ...(step.userMessage === undefined ? {} : { userMessage: step.userMessage }),
        ...(step.toolName === undefined ? {} : { toolName: step.toolName }),
        ...(resolved.success === undefined ? {} : { success: resolved.success }),
        ...(resolved.error === undefined ? {} : { error: resolved.error }),
        ...(step.assistantResponse === undefined ? {} : { assistantResponse: step.assistantResponse }),
      },
      ...(policyDecision === undefined ? {} : { policyDecision }),
      ...(step.modelCallIds === undefined ? {} : { modelCallIds: step.modelCallIds }),
      attribution: { ...emptyAttribution(), ...step.attribution },
    });
  }

  async *replay(run: RunHandle, fromStep: number): AsyncIterable<ExecutionEvent> {
    if (!this.options.replayReader) {
      throw new Error(`${this.id}: replay is not available on this runtime`);
    }
    const events = this.options.replayReader.events(fromStep).filter((event) => event.runId === run.runId);
    for (const event of events) yield event;
  }

  async cancel(run: RunHandle): Promise<void> {
    const queue = this.runs.get(run.runId);
    if (!queue) return;
    queue.items.length = 0;
    queue.done = true;
    wake(queue);
  }

  capabilities(): RuntimeCapabilities {
    return { ...this.options.capabilities };
  }
}
