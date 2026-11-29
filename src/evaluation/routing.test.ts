import { describe, expect, it } from "vitest";
import {
  decideRouting,
  DEFAULT_DIRECT_SYSTEM_PROMPT,
  detectRoutingSignals,
  isRoutingMode,
  ROUTING_MODES,
  routingOverrides,
} from "./routing.js";

describe("decideRouting", () => {
  it("keeps the legacy path untouched", () => {
    const decision = decideRouting("Come funziona una table in Lua?", "legacy");
    expect(decision.route).toBe("agentic");
    expect(decision.suppressSearch).toBe(false);
    expect(decision.suppressCognitiveSections).toBe(false);
    expect(decision.suppressTools).toBe(false);
  });

  it("routes a conceptual Lua question directly", () => {
    const decision = decideRouting("Come funziona una table in Lua?", "auto");
    expect(decision.route).toBe("direct");
    expect(decision.suppressSearch).toBe(true);
    expect(decision.suppressCognitiveSections).toBe(true);
    expect(decision.suppressTools).toBe(true);
  });

  it("routes freshness and research questions to grounded", () => {
    expect(decideRouting("What changed in the latest Lua version?", "auto").route).toBe("grounded");
    expect(decideRouting("Is there prior work on adaptive routing?", "auto").route).toBe("grounded");
    const grounded = decideRouting("What changed in the latest Lua version?", "grounded");
    expect(grounded.suppressSearch).toBe(false);
    expect(grounded.suppressCognitiveSections).toBe(true);
    expect(grounded.suppressTools).toBe(false);
  });

  it("routes memory and workspace questions to agentic", () => {
    expect(decideRouting("Remember the codename we decided last time?", "auto").route).toBe("agentic");
    expect(decideRouting("Run the tests in this repository", "auto").route).toBe("agentic");
    expect(decideRouting("Read package.json and reply with its version", "auto").route).toBe("agentic");
    expect(decideRouting("Search src/ for COMPACT_CORE_SYSTEM_PROMPT", "auto").route).toBe("agentic");
  });

  it("honours forced modes and keeps confidence bounded", () => {
    expect(decideRouting("anything", "direct").route).toBe("direct");
    expect(decideRouting("anything", "agentic").suppressSearch).toBe(false);
    for (const mode of ROUTING_MODES) {
      const decision = decideRouting("anything", mode);
      expect(decision.confidence).toBeGreaterThanOrEqual(0.65);
      expect(decision.confidence).toBeLessThanOrEqual(0.95);
    }
  });

  it("exposes deterministic signal detection and config overrides", () => {
    const signals = detectRoutingSignals("search the latest docs");
    expect(signals.research).toBe(true);
    expect(signals.freshness).toBe(true);
    expect(signals.memory).toBe(false);
    expect(isRoutingMode("direct")).toBe(true);
    expect(isRoutingMode("unknown")).toBe(false);
    expect(routingOverrides("auto")).toEqual({ routingMode: "auto" });
    expect(DEFAULT_DIRECT_SYSTEM_PROMPT.length).toBeGreaterThan(20);
  });
});
