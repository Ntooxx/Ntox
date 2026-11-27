import type { EventLogWriter } from "../kernel/event-log.js";
import type { ExecutionEventInput } from "../kernel/execution-event.js";

export type LayerEventInput = Omit<ExecutionEventInput, "runId"> & { runId?: string };

/** Recording is best-effort: a measurement failure must not break a host turn. */
export function recordLayerEvent(
  writer: EventLogWriter | undefined,
  defaultRunId: string,
  input: LayerEventInput,
): string | null {
  if (!writer) return null;
  try {
    writer.append({ ...input, runId: input.runId ?? defaultRunId });
    return null;
  } catch (error) {
    return `eventLog: ${error instanceof Error ? error.message : String(error)}`;
  }
}
