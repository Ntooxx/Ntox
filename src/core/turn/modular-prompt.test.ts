import { describe, expect, it } from "vitest";
import {
  COMPACT_CORE_SYSTEM_PROMPT,
  buildToolCoupledGuidance,
  compactUserContext,
  isStockSystemPrompt,
} from "./modular-prompt.js";

describe("modular-prompt", () => {
  it("identifies stock system prompts without clobbering custom prompts", () => {
    const stock = "You are Ntox, a CLI agent running as a personal assistant.\n## Shell Commands\n## Job Tracking";
    expect(isStockSystemPrompt(stock)).toBe(true);
    expect(isStockSystemPrompt("Custom assistant prompt")).toBe(false);
    expect(COMPACT_CORE_SYSTEM_PROMPT.length).toBeLessThan(1800);
  });

  it("renders tool-coupled micro-rules only for active tools", () => {
    const readOnly = buildToolCoupledGuidance(new Set(["read", "grep"]));
    expect(readOnly).toBe("");

    const withShellAndWrite = buildToolCoupledGuidance(new Set(["shell", "write"]));
    expect(withShellAndWrite).toContain("## Shell Commands");
    expect(withShellAndWrite).toContain("## Files & Writing");
    expect(withShellAndWrite).not.toContain("## Job Tracking");
  });

  it("compacts user context to name and preferences", () => {
    const full = "\n\n## User Profile\nName: Alice\nGoals: launch v2\nPreferences: concise";
    expect(compactUserContext(full)).toBe("\n\n## User\nName: Alice | Preferences: concise");
  });
});
