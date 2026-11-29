import type { OpenAITool } from "../tools/registry.js";

export const CACHE_BREAKPOINT = "\n<!-- NTOX_CACHE_BREAK -->\n";

export interface AnthropicSystemBlock {
  type: "text";
  text: string;
  cache_control?: { type: "ephemeral" };
}

export function stripCacheBreakpoint(text: string): string {
  return text.includes(CACHE_BREAKPOINT) ? text.replace(CACHE_BREAKPOINT, "\n\n").trim() : text;
}

export function buildAnthropicSystem(system: string): string | AnthropicSystemBlock[] {
  if (!system.includes(CACHE_BREAKPOINT)) return system;
  const idx = system.indexOf(CACHE_BREAKPOINT);
  const staticPrefix = system.slice(0, idx).trim();
  const volatileSuffix = system.slice(idx + CACHE_BREAKPOINT.length).trim();
  const blocks: AnthropicSystemBlock[] = [];
  if (staticPrefix) {
    blocks.push({ type: "text", text: staticPrefix, cache_control: { type: "ephemeral" } });
  }
  if (volatileSuffix) {
    blocks.push({ type: "text", text: volatileSuffix });
  }
  return blocks.length > 0 ? blocks : stripCacheBreakpoint(system);
}

export function buildAnthropicTools(tools: OpenAITool[], withCacheControl: boolean): Record<string, unknown>[] {
  return tools.map((t, index) => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters,
    ...(withCacheControl && index === tools.length - 1 ? { cache_control: { type: "ephemeral" } } : {}),
  }));
}

export function extractCachedTokens(usage: unknown): number | undefined {
  if (!usage || typeof usage !== "object") return undefined;
  const u = usage as {
    prompt_tokens_details?: { cached_tokens?: unknown };
    cache_read_input_tokens?: unknown;
  };
  if (typeof u.prompt_tokens_details?.cached_tokens === "number") {
    return u.prompt_tokens_details.cached_tokens;
  }
  if (typeof u.cache_read_input_tokens === "number") {
    return u.cache_read_input_tokens;
  }
  return undefined;
}
