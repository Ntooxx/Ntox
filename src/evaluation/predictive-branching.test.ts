import { describe, expect, it } from "vitest";
import type { CandidateAction, WorldModelPort } from "../mind/predictive-branching.js";
import { runPredictiveBranchingStudy, type BranchingTask } from "./predictive-branching.js";

const actions: CandidateAction[] = [
  { id: "wrong", description: "guess without evidence" },
  { id: "right", description: "inspect the existing file" },
  { id: "slow", description: "inspect and verify broadly" },
];

const world: WorldModelPort = {
  imagine: (action) => {
    if (action.id === "right") return { progress: 0.95, risk: 0.05, explanation: "direct evidence" };
    if (action.id === "wrong") return { progress: 0.2, risk: 0.9, explanation: "no evidence" };
    return { progress: 0.85, risk: 0.4, explanation: "broad evidence" };
  },
};

const tasks: BranchingTask[] = Array.from({ length: 6 }, (_, index) => ({
  id: `branch-${index + 1}`,
  actions,
  expectedActionId: "right",
}));

describe("predictive branching study harness", () => {
  it("compares K=1 and K branches under an equal token budget", async () => {
    const report = await runPredictiveBranchingStudy({
      tasks,
      world,
      runner: {
        run: (_task, plan) => ({ passed: plan.chosen === "right", tokens: 0 }),
      },
      k: 3,
      tokensPerBranch: 12,
    });
    expect(report.arms.map((arm) => arm.k)).toEqual([1, 3]);
    expect(report.equalBudget).toBe(true);
    expect(report.arms[1].tokens).toBe(report.arms[0].tokens);
    expect(report.arms[0].paddedTokens).toBe(144);
    expect(report.arms[1].paddedTokens).toBe(0);
    expect(report.arms[0].passed).toBe(0);
    expect(report.arms[1].passed).toBe(6);
    expect(report.memory.planner).toBe(24);
    expect(report.memory.worldModel).toBe(24);
    expect(typeof report.pairedZ).toBe("number");
    expect(report.ci.confidence).toBe(0.95);
    expect(report.note).toContain("No gain is claimed");
  });

  it("keeps a K=1 baseline honest when the first action is not the expected one", async () => {
    const report = await runPredictiveBranchingStudy({
      tasks: tasks.slice(0, 2),
      world,
      runner: { run: () => ({ passed: false, tokens: 0 }) },
      k: 2,
    });
    expect(report.arms[0].passed).toBe(0);
    expect(report.arms[0].tokens).toBe(report.arms[1].tokens);
  });
});
