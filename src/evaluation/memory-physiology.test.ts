import { describe, expect, it } from "vitest";
import { createMemoryStore, type PhysiologyStore } from "../memory/physiology.js";
import { ALL_PHYSIOLOGY_ARMS, runPhysiologyArms, type PhysiologyTask } from "./memory-physiology.js";

function seededStore(): PhysiologyStore {
  const store = createMemoryStore();
  store.addEpisode("the ledger value for harbor is blue-ember");
  store.addEpisode("the ledger value for cedar is navy-ember");
  store.addEpisode("ledger verification guidance for ember");
  return store;
}

const tasks: PhysiologyTask[] = Array.from({ length: 8 }, (_, index) => ({
  id: `task-${index + 1}`,
  query: "what is the ledger value?",
  uncertainty: index % 2 === 0 ? 0.9 : 0.1,
}));

describe("memory physiology ablation arms", () => {
  it("runs all three arms with equal token accounting and per-arm store metrics", async () => {
    const report = await runPhysiologyArms({
      store: seededStore(),
      storeFactory: seededStore,
      tasks,
      runner: {
        run: (_task, context) => ({
          passed: context.items.some((item) => item.includes("ledger")),
          tokens: 0,
        }),
      },
      armOptions: { intervalTasks: 4, retrievalLimit: 3, retrievalCost: 0.2 },
    });

    expect(report.arms.map((arm) => arm.arm)).toEqual(ALL_PHYSIOLOGY_ARMS);
    expect(report.equalCompute).toBe(true);
    for (const arm of report.arms) {
      expect(arm.total).toBe(8);
      expect(arm.curve).toHaveLength(8);
      expect(
        arm.curve.every((point) => typeof point.storeSizeBytes === "number" && typeof point.retryLoops === "number"),
      ).toBe(true);
    }
    const gated = report.arms.find((arm) => arm.arm === "gated")!;
    expect(gated.passed).toBeLessThan(8);
    expect(gated.passed).toBeGreaterThan(0);
    const withSleep = report.arms.find((arm) => arm.arm === "gated+sleep")!;
    expect(withSleep.consolidation).toHaveLength(2);
    expect(withSleep.consolidation.every((entry) => entry.storeSizeBytes > 0)).toBe(true);
    expect(report.note).toContain("no claim is made");
  });

  it("accepts a single-arm run for screening", async () => {
    const report = await runPhysiologyArms({
      store: seededStore(),
      storeFactory: seededStore,
      tasks: tasks.slice(0, 2),
      arms: ["gated"],
      runner: { run: () => ({ passed: true, tokens: 0 }) },
    });
    expect(report.arms).toHaveLength(1);
    expect(report.arms[0].arm).toBe("gated");
  });
});
