import { mkdtempSync, existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  generateRoutingStudyMarkdown,
  ROUTING_CASES,
  runRoutingStudy,
  saveRoutingStudyReport,
} from "./routing-study.js";
import type { RoutingRunResult, RoutingStudyOptions } from "./routing-study.js";

describe("runRoutingStudy", () => {
  it("records all six telemetry parameters for every case and arm", async () => {
    const report = await runRoutingStudy({
      cases: ROUTING_CASES.slice(0, 2),
      arms: ["legacy", "direct"],
      repetitions: 2,
      runner: async ({ arm, decision }): Promise<RoutingRunResult> => ({
        response: `answer-${arm}`,
        systemPrompt: `prompt-${arm}`,
        inputTokens: decision.suppressSearch ? 10 : 20,
        outputTokens: 30,
        modelCalls: decision.suppressTools ? 1 : 2,
        toolCalls: decision.suppressSearch ? 0 : 1,
      }),
    });

    expect(report.observations).toHaveLength(8);
    expect(report.observations[0].arm).toBe("legacy");
    expect(report.observations.at(-1)?.arm).toBe("direct");
    for (const observation of report.observations) {
      expect(observation.systemPromptTokens).toBeGreaterThan(0);
      expect(observation.inputTokens).toBeGreaterThan(0);
      expect(observation.outputTokens).toBeGreaterThan(0);
      expect(observation.modelCalls).toBeGreaterThan(0);
      expect(observation.toolCalls).toBeGreaterThanOrEqual(0);
      expect(observation.durationMs).toBeGreaterThanOrEqual(0);
      expect(observation.route).toBeTypeOf("string");
    }
    expect(report.summaries).toHaveLength(2);
    expect(report.comparison?.baselineArm).toBe("legacy");
    expect(report.comparison?.candidateArm).toBe("direct");
    expect(report.comparison?.deltas.toolCalls.delta).toBeLessThan(0);
  });

  it("is deterministic for a fixed runner", async () => {
    const options: RoutingStudyOptions = {
      cases: ROUTING_CASES.slice(0, 3),
      arms: ["legacy", "auto", "direct"],
      repetitions: 1,
      runner: async ({ arm }): Promise<RoutingRunResult> => ({ response: arm, systemPrompt: arm, durationMs: 0 }),
    };
    const first = await runRoutingStudy(options);
    const second = await runRoutingStudy(options);
    const comparable = (report: typeof first) => ({ ...report, generatedAt: 0 });
    expect(JSON.stringify(comparable(first))).toBe(JSON.stringify(comparable(second)));
  });

  it("classifies expected routes and renders a readable report", async () => {
    const report = await runRoutingStudy({
      cases: ROUTING_CASES,
      arms: ["auto"],
      runner: async ({ arm }): Promise<RoutingRunResult> => ({ response: `answer-${arm}` }),
    });
    expect(report.summaries[0].expectedRouteMatches).toBe(ROUTING_CASES.length);
    const markdown = generateRoutingStudyMarkdown(report);
    expect(markdown).toContain("Adaptive routing A/B study");
    expect(markdown).toContain("| auto |");
  });

  it("saves JSON and markdown reports", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ntox-routing-"));
    try {
      const report = await runRoutingStudy({
        cases: ROUTING_CASES.slice(0, 1),
        arms: ["direct"],
        runner: async () => ({ response: "ok" }),
      });
      const { jsonPath, mdPath } = saveRoutingStudyReport(report, dir);
      expect(existsSync(jsonPath)).toBe(true);
      expect(existsSync(mdPath)).toBe(true);
      expect(JSON.parse(readFileSync(jsonPath, "utf-8")).arms).toEqual(["direct"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
