import { describe, expect, it } from "vitest";
import { DualBranchMemory, planBranching, type CandidateAction, type WorldModelPort } from "./predictive-branching.js";

const actions: CandidateAction[] = [
  { id: "a", description: "read the manifest" },
  { id: "b", description: "guess the manifest" },
  { id: "c", description: "check the ledger" },
];

const world: WorldModelPort = {
  imagine: (action) => {
    if (action.id === "a") return { progress: 0.9, risk: 0.1, explanation: "existing file located" };
    if (action.id === "b") return { progress: 0.5, risk: 0.8, explanation: "speculative" };
    return { progress: 0.6, risk: 0.2, explanation: "partial context" };
  },
};

describe("predictive branching", () => {
  it("weights imagined branches and chooses the highest utility action", async () => {
    const plan = await planBranching(actions, world, { k: 3, tokensPerBranch: 12 });
    expect(plan.k).toBe(3);
    expect(plan.chosen).toBe("a");
    expect(plan.scores).toHaveLength(3);
    expect(plan.scores.reduce((sum, score) => sum + score.weight, 0)).toBeCloseTo(1);
    expect(plan.scores[0].utility).toBeCloseTo(0.85);
    expect(plan.tokenCost).toBe(36);
    expect(plan.reason).toContain("imagined 3 candidate branches");
  });

  it("reduces K to fit the token budget and accounts for the cost", async () => {
    const plan = await planBranching(actions, world, { k: 3, tokensPerBranch: 12, tokenBudget: 25 });
    expect(plan.k).toBe(2);
    expect(plan.requestedK).toBe(3);
    expect(plan.tokenCost).toBe(24);
    expect(plan.reason).toContain("reduced K");
  });

  it("keeps planner and world-model experience separate", async () => {
    const memory = new DualBranchMemory();
    const plan = await planBranching(actions, world, { k: 2 });
    for (const score of plan.scores) {
      memory.record("planner", { ...score });
      memory.record("worldModel", { ...score });
    }
    expect(memory.stats()).toEqual({ planner: 2, worldModel: 2 });
    expect(memory.get("planner")[0].branchKind).toBe("planner");
    expect(memory.get("worldModel")[0].branchKind).toBe("worldModel");
  });
});
