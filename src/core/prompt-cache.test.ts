import { describe, expect, it } from "vitest";
import {
  CACHE_BREAKPOINT,
  buildAnthropicSystem,
  buildAnthropicTools,
  extractCachedTokens,
  stripCacheBreakpoint,
} from "./prompt-cache.js";

describe("prompt-cache", () => {
  it("splits system prompt at cache breakpoint with ephemeral cache_control", () => {
    const system = `STATIC PREFIX${CACHE_BREAKPOINT}VOLATILE SUFFIX`;
    const blocks = buildAnthropicSystem(system);
    expect(blocks).toEqual([
      { type: "text", text: "STATIC PREFIX", cache_control: { type: "ephemeral" } },
      { type: "text", text: "VOLATILE SUFFIX" },
    ]);
    expect(stripCacheBreakpoint(system)).toBe("STATIC PREFIX\n\nVOLATILE SUFFIX");
  });

  it("leaves plain system strings unchanged when no breakpoint exists", () => {
    expect(buildAnthropicSystem("Plain system")).toBe("Plain system");
  });

  it("attaches cache_control only to the last Anthropic tool when enabled", () => {
    const tools = [
      { type: "function" as const, function: { name: "a", description: "A", parameters: {} } },
      { type: "function" as const, function: { name: "b", description: "B", parameters: {} } },
    ];
    const cached = buildAnthropicTools(tools, true);
    expect(cached[0]).not.toHaveProperty("cache_control");
    expect(cached[1]).toHaveProperty("cache_control", { type: "ephemeral" });
  });

  it("extracts cached tokens from OpenAI and Anthropic usage shapes", () => {
    expect(extractCachedTokens({ prompt_tokens_details: { cached_tokens: 1200 } })).toBe(1200);
    expect(extractCachedTokens({ cache_read_input_tokens: 950 })).toBe(950);
    expect(extractCachedTokens({})).toBeUndefined();
  });
});
