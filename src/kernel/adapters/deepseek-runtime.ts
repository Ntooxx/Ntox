import type { EventLogWriter } from "../event-log.js";
import { EventStreamRuntime, type AdapterOptions } from "../runtime-adapter.js";
import type { ToolCallPolicy } from "../runtime-contract.js";

export interface DeepSeekRuntimeOptions {
  eventLog: EventLogWriter;
  policy: ToolCallPolicy;
}

/**
 * DeepSeek Harness adapter. It translates the existing Cordis plugin lifecycle
 * (`agent/pre-step`, `tools/result`, `session/event`) into the shared event schema.
 * It deliberately declares replay=false: the engine does not expose a replayable
 * trace, so credit attribution must not claim counterfactual execution here.
 *
 * liveDriverValidated is false until the dsh toolchain is installed and a live
 * conformance run is recorded. The wrap-and-compare scripts remain the place for
 * that validation; nothing here claims a live run happened.
 */
export function createDeepSeekRuntime(options: DeepSeekRuntimeOptions): EventStreamRuntime {
  const config: AdapterOptions = {
    id: "dsh",
    version: "0.1.0",
    capabilities: {
      replay: false,
      snapshot: false,
      hooks: true,
      isolation: "process",
      policyEnforced: true,
      liveDriverValidated: false,
    },
    eventLog: options.eventLog,
    policy: options.policy,
  };
  return new EventStreamRuntime(config);
}
