import { createEventLogReader, createEventLogWriter } from "../event-log.js";
import { EventStreamRuntime, type AdapterOptions } from "../runtime-adapter.js";
import type { ToolCallPolicy } from "../runtime-contract.js";

export interface NativeRuntimeOptions {
  path?: string;
  policy: ToolCallPolicy;
}

/** NTOX-native is the reference adapter: it can replay from its own durable log. */
export function createNativeRuntime(options: NativeRuntimeOptions): EventStreamRuntime {
  const config: AdapterOptions = {
    id: "ntox-native",
    version: "0.1.0",
    capabilities: {
      replay: true,
      snapshot: false,
      hooks: true,
      isolation: "process",
      policyEnforced: true,
      liveDriverValidated: true,
    },
    eventLog: createEventLogWriter(options.path),
    replayReader: createEventLogReader(options.path),
    policy: options.policy,
  };
  return new EventStreamRuntime(config);
}
