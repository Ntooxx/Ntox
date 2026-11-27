import type { EventLogWriter } from "../event-log.js";
import { EventStreamRuntime, type AdapterOptions } from "../runtime-adapter.js";
import type { ToolCallPolicy } from "../runtime-contract.js";

export interface KiloRuntimeOptions {
  eventLog: EventLogWriter;
  policy: ToolCallPolicy;
}

/**
 * Kilo adapter. No Kilo code is vendored: the engine is driven out of process
 * through a headless stdio bridge (see kilo-process.ts) when a CLI is configured.
 *
 * replay=false and liveDriverValidated=false are honest declarations: no Kilo CLI
 * was available in the Phase 2 environment, so only the translation layer and
 * process bridge have been conformance-tested, not a live Kilo run.
 */
export function createKiloRuntime(options: KiloRuntimeOptions): EventStreamRuntime {
  const config: AdapterOptions = {
    id: "kilo",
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
