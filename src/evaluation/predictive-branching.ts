import {
  DualBranchMemory,
  planBranching,
  type BranchPlan,
  type CandidateAction,
  type WorldModelPort,
} from "../mind/predictive-branching.js";
import { bootstrapCI, mean, pairedDifferences, stddev } from "./stats.js";

/**
 * E7 ablation harness: K=1 versus K branches under an equal token budget.
 * Results are reported only when a paired run exists; this module itself makes
 * no performance claim.
 */
export interface BranchingTask {
  id: string;
  actions: CandidateAction[];
  expectedActionId: string;
}

export interface BranchingRunResult {
  passed: boolean;
  tokens: number;
}

export interface BranchingRunner {
  run(task: BranchingTask, plan: BranchPlan): BranchingRunResult | Promise<BranchingRunResult>;
}

export interface BranchingStudyOptions {
  tasks: BranchingTask[];
  world: WorldModelPort;
  runner: BranchingRunner;
  k?: number;
  tokensPerBranch?: number;
  memory?: DualBranchMemory;
}

export interface BranchingArm {
  k: number;
  passRate: number;
  passed: number;
  tokens: number;
  paddedTokens: number;
}

export interface BranchingStudyReport {
  arms: BranchingArm[];
  pairedZ: number | null;
  ci: ReturnType<typeof bootstrapCI>;
  equalBudget: boolean;
  memory: { planner: number; worldModel: number };
  note: string;
}

export async function runPredictiveBranchingStudy(options: BranchingStudyOptions): Promise<BranchingStudyReport> {
  const k = Math.max(2, options.k ?? 3);
  const tokensPerBranch = Math.max(1, options.tokensPerBranch ?? 12);
  const budget = k * tokensPerBranch;
  const memory = options.memory ?? new DualBranchMemory();
  const scores: { baseline: number[]; treatment: number[] } = { baseline: [], treatment: [] };
  const arms: BranchingArm[] = [];

  for (const armK of [1, k]) {
    let passed = 0;
    let tokens = 0;
    let paddedTokens = 0;
    for (const task of options.tasks) {
      const plan = await planBranching(task.actions, options.world, {
        k: armK,
        tokensPerBranch,
        tokenBudget: budget,
      });
      for (const score of plan.scores) {
        memory.record("planner", {
          actionId: score.actionId,
          progress: score.progress,
          risk: score.risk,
          utility: score.utility,
        });
        memory.record("worldModel", {
          actionId: score.actionId,
          progress: score.progress,
          risk: score.risk,
          utility: score.utility,
        });
      }
      const padding = budget - plan.tokenCost;
      paddedTokens += padding;
      const result = await options.runner.run(task, plan);
      if (result.passed) passed++;
      tokens += result.tokens + plan.tokenCost + padding;
      if (armK === 1) scores.baseline.push(result.passed ? 1 : 0);
      else scores.treatment.push(result.passed ? 1 : 0);
    }
    arms.push({
      k: armK,
      passRate: options.tasks.length ? passed / options.tasks.length : 0,
      passed,
      tokens,
      paddedTokens,
    });
  }

  const diffs = pairedDifferences(scores.baseline, scores.treatment);
  const ci = bootstrapCI(diffs, { seed: 4242, iterations: 2000 });
  const sd = stddev(diffs);
  const pairedZ = diffs.length === 0 || sd === 0 ? 0 : mean(diffs) / (sd / Math.sqrt(diffs.length));

  return {
    arms,
    pairedZ,
    ci,
    equalBudget: arms.length === 2 && arms[0].tokens === arms[1].tokens,
    memory: memory.stats(),
    note: "K=1 padding makes token counts equal. No gain is claimed without a sealed, paired run.",
  };
}
