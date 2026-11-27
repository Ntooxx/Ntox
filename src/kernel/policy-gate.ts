import type { Tool, WorkspaceProfile } from "../types/index.js";
import { createPolicyRuntime, enforceToolPolicy } from "../core/policy.js";
import type { ToolCallPolicy } from "./runtime-contract.js";

/**
 * The single bridge from the execution contract to NTOX's immutable policy
 * runtime. Every adapter's tool call goes through this function; adapters never
 * execute engine tool calls themselves.
 */
export function createPolicyToolGate(profile: WorkspaceProfile): ToolCallPolicy {
  return async (call) => {
    const tool: Tool = {
      name: call.name,
      description: "",
      parameters: {},
      execute: async () => ({ success: true }),
    };
    const result = await enforceToolPolicy(tool, createPolicyRuntime(profile)).execute(call.args);
    return { allowed: result.success, reason: result.error ?? "allowed" };
  };
}
