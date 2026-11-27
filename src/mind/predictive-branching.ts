/**
 * Phase 6 predictive branching primitive (MPPI-style, small K).
 * The world model only imagines outcomes; it never executes actions. Token cost
 * is explicit so a branching gain can be tested against an equal-token control.
 */

export interface CandidateAction {
  id: string;
  description: string;
}

export interface ImaginedOutcome {
  progress: number;
  risk: number;
  explanation: string;
}

export interface WorldModelPort {
  imagine(action: CandidateAction): ImaginedOutcome | Promise<ImaginedOutcome>;
}

export interface BranchScore {
  actionId: string;
  progress: number;
  risk: number;
  utility: number;
  weight: number;
}

export interface BranchPlan {
  k: number;
  requestedK: number;
  scores: BranchScore[];
  chosen: string | null;
  tokenCost: number;
  reason: string;
}

export interface BranchingOptions {
  k?: number;
  riskWeight?: number;
  temperature?: number;
  tokensPerBranch?: number;
  tokenBudget?: number;
}

export interface BranchExperience {
  branchKind: "planner" | "worldModel";
  actionId: string;
  progress: number;
  risk: number;
  utility: number;
  at: string;
}

/** Dual experience memory: planner branches and world-model branches stay separate. */
export class DualBranchMemory {
  private readonly planner: BranchExperience[] = [];
  private readonly worldModel: BranchExperience[] = [];

  record(kind: BranchExperience["branchKind"], experience: Omit<BranchExperience, "branchKind" | "at">): void {
    const entry: BranchExperience = { ...experience, branchKind: kind, at: new Date().toISOString() };
    if (kind === "planner") this.planner.push(entry);
    else this.worldModel.push(entry);
  }

  get(kind: BranchExperience["branchKind"]): BranchExperience[] {
    return [...(kind === "planner" ? this.planner : this.worldModel)];
  }

  stats(): { planner: number; worldModel: number } {
    return { planner: this.planner.length, worldModel: this.worldModel.length };
  }
}

export async function planBranching(
  actions: CandidateAction[],
  world: WorldModelPort,
  options: BranchingOptions = {},
): Promise<BranchPlan> {
  const requestedK = Math.max(1, options.k ?? 3);
  const tokensPerBranch = Math.max(0, options.tokensPerBranch ?? 12);
  const budget = options.tokenBudget ?? Number.MAX_SAFE_INTEGER;
  const affordable = Math.max(1, Math.min(requestedK, Math.floor(budget / Math.max(1, tokensPerBranch))));
  const k = Math.min(affordable, actions.length);
  const riskWeight = options.riskWeight ?? 0.5;
  const temperature = Math.max(0.01, options.temperature ?? 0.5);
  const candidates = actions.slice(0, k);

  const imagined = await Promise.all(candidates.map((action) => world.imagine(action)));
  const unweighted = imagined.map((outcome) => {
    const progress = Math.max(0, Math.min(1, outcome.progress));
    const risk = Math.max(0, Math.min(1, outcome.risk));
    return { progress, risk, utility: progress - riskWeight * risk };
  });
  const maxUtility = Math.max(...unweighted.map((item) => item.utility));
  const exponents = unweighted.map((item) => Math.exp((item.utility - maxUtility) / temperature));
  const total = exponents.reduce((sum, value) => sum + value, 0);
  const scores: BranchScore[] = unweighted.map((item, index) => ({
    actionId: candidates[index].id,
    progress: item.progress,
    risk: item.risk,
    utility: item.utility,
    weight: total === 0 ? 0 : exponents[index] / total,
  }));
  const best = [...scores].sort(
    (a, b) => b.weight - a.weight || b.utility - a.utility || a.actionId.localeCompare(b.actionId),
  )[0];

  return {
    k,
    requestedK,
    scores,
    chosen: best?.actionId ?? null,
    tokenCost: k * tokensPerBranch,
    reason:
      k < requestedK
        ? `reduced K from ${requestedK} to ${k} to fit token budget ${budget}`
        : `imagined ${k} candidate branches at ${tokensPerBranch} tokens each`,
  };
}
