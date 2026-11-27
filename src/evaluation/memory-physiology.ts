import {
  consolidate,
  epistemicGate,
  type ConsolidationReport,
  type MemoryTier,
  type PhysiologyStore,
} from "../memory/physiology.js";

/**
 * Phase 5 ablation runner. Arms are opt-in; the default cognitive layer is
 * untouched. "Equal compute" is enforced by padding a skipped retrieval with
 * neutral filler of the same estimated token count.
 */
export type PhysiologyArm = "always-retrieve" | "gated" | "gated+sleep";

export const ALL_PHYSIOLOGY_ARMS: PhysiologyArm[] = ["always-retrieve", "gated", "gated+sleep"];

export interface PhysiologyTask {
  id: string;
  query: string;
  uncertainty: number;
}

export interface RetrievalContext {
  items: string[];
  tokens: number;
  retrieved: boolean;
  tier: MemoryTier | null;
  filler: boolean;
}

export interface TaskRunResult {
  passed: boolean;
  tokens: number;
}

export interface PhysiologyTaskRunner {
  run(task: PhysiologyTask, context: RetrievalContext): TaskRunResult | Promise<TaskRunResult>;
}

export interface ArmOptions {
  retrievalLimit?: number;
  retrievalCost?: number;
  intervalTasks?: number;
}

export interface AccuracyPoint {
  completedTasks: number;
  passRate: number;
  storeSizeBytes: number;
  retryLoops: number;
}

export interface PhysiologyArmResult {
  arm: PhysiologyArm;
  passRate: number;
  passed: number;
  total: number;
  tokens: number;
  storeSizeBytes: number;
  retryLoops: number;
  consolidation: ConsolidationReport[];
  curve: AccuracyPoint[];
}

export interface PhysiologyReport {
  arms: PhysiologyArmResult[];
  equalCompute: boolean;
  note: string;
}

export function estimateTokens(text: string): number {
  return text.trim().length === 0 ? 0 : text.trim().split(/\s+/).length;
}

function fillerFor(tokens: number): string {
  if (tokens <= 0) return "";
  return Array.from({ length: tokens }, () => "neutral").join(" ");
}

function contextFor(
  arm: PhysiologyArm,
  task: PhysiologyTask,
  store: PhysiologyStore,
  options: ArmOptions,
  budgetTokens: number,
): RetrievalContext {
  const limit = Math.max(1, options.retrievalLimit ?? 3);
  const episodes = store.episodes();
  const rules = store.rules();
  const reference = episodes.slice(0, limit).map((episode) => episode.text);

  let items: string[] = reference;
  let tier: MemoryTier | null = "episodic";
  let retrieved = true;
  if (arm !== "always-retrieve") {
    const decision = epistemicGate({
      query: task.query,
      uncertainty: task.uncertainty,
      available: { episodic: episodes.length, semantic: rules.length, procedural: 0 },
      retrievalCost: options.retrievalCost ?? 0.2,
    });
    retrieved = decision.retrieve;
    tier = decision.tier;
    if (!decision.retrieve) items = [];
    else if (decision.tier === "semantic") items = rules.slice(0, limit).map((rule) => rule.text);
    else items = episodes.slice(0, limit).map((episode) => episode.text);
  }

  const filler = !retrieved;
  let used = 0;
  const budgeted: string[] = [];
  for (const item of items) {
    const size = estimateTokens(item);
    if (used + size > budgetTokens) break;
    budgeted.push(item);
    used += size;
  }
  const padding = budgetTokens - used;
  if (padding > 0) budgeted.push(fillerFor(padding));
  return {
    items: budgeted,
    tokens: budgetTokens,
    retrieved,
    tier: filler ? null : tier,
    filler,
  };
}

export async function runPhysiologyArms(options: {
  store: PhysiologyStore;
  /** Required for paired arms: each arm must start from identical store state. */
  storeFactory?: () => PhysiologyStore;
  tasks: PhysiologyTask[];
  runner: PhysiologyTaskRunner;
  arms?: PhysiologyArm[];
  armOptions?: ArmOptions;
}): Promise<PhysiologyReport> {
  const arms = options.arms ?? ALL_PHYSIOLOGY_ARMS;
  const results: PhysiologyArmResult[] = [];
  const limit = Math.max(1, options.armOptions?.retrievalLimit ?? 3);
  // Fixed across arms and across the run: consolidation cannot change the budget.
  const budgetTokens = options.store
    .episodes()
    .slice(0, limit)
    .reduce((sum, episode) => sum + estimateTokens(episode.text), 0);

  for (const arm of arms) {
    const store = options.storeFactory ? options.storeFactory() : options.store;
    let passed = 0;
    let tokens = 0;
    const consolidation: ConsolidationReport[] = [];
    const curve: AccuracyPoint[] = [];
    for (let index = 0; index < options.tasks.length; index++) {
      const task = options.tasks[index];
      const context = contextFor(arm, task, store, options.armOptions ?? {}, budgetTokens);
      const result = await options.runner.run(task, context);
      if (result.passed) passed++;
      tokens += result.tokens + context.tokens;
      if (arm === "gated+sleep") {
        const report = consolidate({
          store,
          intervalTasks: options.armOptions?.intervalTasks ?? 4,
          completedTasks: index + 1,
        });
        if (report.ran) consolidation.push(report);
      }
      curve.push({
        completedTasks: index + 1,
        passRate: passed / (index + 1),
        storeSizeBytes: store.storeSizeBytes(),
        retryLoops: store.retryLoopCount(),
      });
    }
    results.push({
      arm,
      passRate: options.tasks.length ? passed / options.tasks.length : 0,
      passed,
      total: options.tasks.length,
      tokens,
      storeSizeBytes: store.storeSizeBytes(),
      retryLoops: store.retryLoopCount(),
      consolidation,
      curve,
    });
  }

  const tokenCounts = results.map((result) => result.tokens);
  const equalCompute = tokenCounts.every((count) => count === tokenCounts[0]);
  return {
    arms: results,
    equalCompute,
    note: "Accuracy values are arm measurements only; no claim is made until a sealed, paired run is scored.",
  };
}
