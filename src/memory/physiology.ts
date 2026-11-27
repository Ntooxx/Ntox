import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { MemoryStore } from "./episodic.js";

/**
 * Phase 5 epistemic gate and sleep consolidation. Both are opt-in ablation arms;
 * neither changes the default cognitive layer. The gate is a transparent rule,
 * not a trained control head. All decisions are auditable from their inputs.
 */

export type MemoryTier = "episodic" | "semantic" | "procedural";

export interface GateInput {
  query: string;
  /** 0..1 uncertainty estimate supplied by the caller. */
  uncertainty: number;
  /** Number of available items per tier. */
  available: Record<MemoryTier, number>;
  /** Cost of retrieving one item, in the same units as expected information gain. */
  retrievalCost: number;
}

export interface GateDecision {
  retrieve: boolean;
  tier: MemoryTier | null;
  expectedGain: number;
  reason: string;
}

const TIERS: MemoryTier[] = ["episodic", "semantic", "procedural"];

export function epistemicGate(input: GateInput): GateDecision {
  const uncertainty = Math.max(0, Math.min(1, input.uncertainty));
  const tier =
    [...TIERS]
      .sort((a, b) => input.available[b] - input.available[a] || TIERS.indexOf(a) - TIERS.indexOf(b))
      .find((candidate) => input.available[candidate] > 0) ?? null;
  const count = tier ? input.available[tier] : 0;
  // Auditable proxy for expected information gain: uncertainty saturates once
  // there are five candidate items. No learned head, no hidden state.
  const expectedGain = uncertainty * Math.min(1, count / 5);
  const retrieve = tier !== null && expectedGain > Math.max(0, input.retrievalCost);
  return {
    retrieve,
    tier: retrieve ? tier : null,
    expectedGain,
    reason: retrieve
      ? `expectedGain ${expectedGain.toFixed(3)} exceeds retrievalCost ${input.retrievalCost}; retrieve from ${tier}`
      : `expectedGain ${expectedGain.toFixed(3)} does not exceed retrievalCost ${input.retrievalCost}; skip retrieval`,
  };
}

export interface EpisodeLike {
  id: string;
  text: string;
  timestamp: number;
}

export interface RuleLike {
  id: string;
  text: string;
  strength: number;
  uses: number;
  sourceEpisodeIds: string[];
}

export interface PhysiologyStore {
  addEpisode(text: string, timestamp?: number): string;
  episodes(): EpisodeLike[];
  deleteEpisode(id: string): boolean;
  rules(): RuleLike[];
  upsertRule(text: string, sourceEpisodeIds: string[]): RuleLike;
  decayRule(id: string, factor: number): void;
  deleteRule(id: string): boolean;
  storeSizeBytes(): number;
  retryLoopCount(): number;
  recordRetry(): void;
}

export interface ConsolidationInput {
  store: PhysiologyStore;
  /** Pre-registered: run only when completedTasks is a positive multiple of this. */
  intervalTasks: number;
  completedTasks: number;
  minClusterSize?: number;
  decayFactor?: number;
  minStrength?: number;
}

export interface ConsolidationReport {
  ran: boolean;
  reason: string;
  clusters: number;
  rulesPromoted: number;
  rulesDecayed: number;
  rulesDeleted: number;
  episodesDeleted: number;
  storeSizeBytes: number;
  retryLoops: number;
}

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "when",
  "then",
  "after",
  "before",
  "failed",
  "error",
]);

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 3 && !STOPWORDS.has(token)),
  );
}

/** Deterministic keyword clustering — labels are never used for credit. */
export function clusterEpisodes(episodes: EpisodeLike[], minClusterSize: number): EpisodeLike[][] {
  const clusters: EpisodeLike[][] = [];
  for (const episode of episodes) {
    const tokenSet = tokens(episode.text);
    const target = clusters.find((cluster) => {
      const baseline = tokens(cluster.map((item) => item.text).join(" "));
      return [...tokenSet].some((token) => baseline.has(token));
    });
    if (target) target.push(episode);
    else clusters.push([episode]);
  }
  return clusters.filter((cluster) => cluster.length >= minClusterSize);
}

export function consolidate(input: ConsolidationInput): ConsolidationReport {
  const interval = Math.max(1, input.intervalTasks);
  const shouldRun = input.completedTasks > 0 && input.completedTasks % interval === 0;
  const report: ConsolidationReport = {
    ran: shouldRun,
    reason: shouldRun
      ? `consolidation interval reached at ${input.completedTasks} tasks`
      : `not due at ${input.completedTasks} tasks`,
    clusters: 0,
    rulesPromoted: 0,
    rulesDecayed: 0,
    rulesDeleted: 0,
    episodesDeleted: 0,
    storeSizeBytes: input.store.storeSizeBytes(),
    retryLoops: input.store.retryLoopCount(),
  };
  if (!shouldRun) return report;

  const minClusterSize = Math.max(2, input.minClusterSize ?? 2);
  const factor = input.decayFactor ?? 0.9;
  const minStrength = input.minStrength ?? 0.15;
  const clusters = clusterEpisodes(input.store.episodes(), minClusterSize);
  report.clusters = clusters.length;

  for (const cluster of clusters) {
    const topic = [...tokens(cluster.map((item) => item.text).join(" "))].sort().slice(0, 3).join(" ");
    const constraint = `When handling ${topic || "this task"}: verify the failing step before retrying.`;
    input.store.upsertRule(
      constraint,
      cluster.map((item) => item.id),
    );
    report.rulesPromoted++;
    for (const episode of cluster) {
      if (input.store.deleteEpisode(episode.id)) report.episodesDeleted++;
    }
  }

  for (const rule of input.store.rules()) {
    if (rule.uses <= 1) {
      input.store.decayRule(rule.id, factor);
      report.rulesDecayed++;
      if (rule.strength * factor < minStrength) {
        input.store.deleteRule(rule.id);
        report.rulesDeleted++;
      }
    }
  }

  report.storeSizeBytes = input.store.storeSizeBytes();
  report.retryLoops = input.store.retryLoopCount();
  return report;
}

/** In-memory store for tests and isolated ablation runs. */
export function createMemoryStore(): PhysiologyStore {
  let episodes: EpisodeLike[] = [];
  let rules: RuleLike[] = [];
  let retries = 0;
  return {
    addEpisode: (text, timestamp = Date.now()) => {
      const id = `ep_${episodes.length + 1}`;
      episodes.push({ id, text, timestamp });
      return id;
    },
    episodes: () => [...episodes],
    deleteEpisode: (id) => {
      const before = episodes.length;
      episodes = episodes.filter((episode) => episode.id !== id);
      return episodes.length < before;
    },
    rules: () => rules.map((rule) => ({ ...rule, sourceEpisodeIds: [...rule.sourceEpisodeIds] })),
    upsertRule: (text, sourceEpisodeIds) => {
      const existing = rules.find((rule) => rule.text === text);
      if (existing) {
        existing.uses++;
        existing.strength = Math.min(1, existing.strength + 0.1);
        existing.sourceEpisodeIds = [...new Set([...existing.sourceEpisodeIds, ...sourceEpisodeIds])];
        return { ...existing };
      }
      const rule: RuleLike = {
        id: `rule_${rules.length + 1}`,
        text,
        strength: 0.5,
        uses: 1,
        sourceEpisodeIds: [...sourceEpisodeIds],
      };
      rules.push(rule);
      return { ...rule };
    },
    decayRule: (id, factor) => {
      const rule = rules.find((item) => item.id === id);
      if (rule) rule.strength = Math.max(0, rule.strength * factor);
    },
    deleteRule: (id) => {
      const before = rules.length;
      rules = rules.filter((rule) => rule.id !== id);
      return rules.length < before;
    },
    storeSizeBytes: () => Buffer.byteLength(JSON.stringify({ episodes, rules })),
    retryLoopCount: () => retries,
    recordRetry: () => {
      retries++;
    },
  };
}

/** Adapter over the real MemoryStore. Rules persist outside the episode log. */
export function memoryStorePhysiology(
  store: MemoryStore,
  rulePath?: string,
  retryCounter: { value: number } = { value: 0 },
): PhysiologyStore {
  const path = rulePath ?? join(process.env.NTOX_DIR ?? ".", "cognition", "physiology-rules.json");
  let rules: RuleLike[] = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as RuleLike[]) : [];
  const persist = (): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(rules), "utf8");
  };
  return {
    addEpisode: (text, timestamp = Date.now()) => {
      const episode = store.addEpisode("physiology", text, "", [], undefined);
      void timestamp;
      return episode.id;
    },
    episodes: () =>
      store.getRecent(10000).map((episode) => ({
        id: episode.id,
        text: `${episode.userMessage} ${episode.assistantResponse}`,
        timestamp: episode.timestamp,
      })),
    deleteEpisode: (id) => store.deleteEpisode(id),
    rules: () => rules.map((rule) => ({ ...rule })),
    upsertRule: (text, sourceEpisodeIds) => {
      const existing = rules.find((rule) => rule.text === text);
      if (existing) {
        existing.uses++;
        existing.strength = Math.min(1, existing.strength + 0.1);
        existing.sourceEpisodeIds = [...new Set([...existing.sourceEpisodeIds, ...sourceEpisodeIds])];
      } else {
        rules.push({
          id: `rule_${rules.length + 1}`,
          text,
          strength: 0.5,
          uses: 1,
          sourceEpisodeIds: [...sourceEpisodeIds],
        });
      }
      persist();
      return { ...rules[rules.length - 1] };
    },
    decayRule: (id, factor) => {
      const rule = rules.find((item) => item.id === id);
      if (rule) rule.strength = Math.max(0, rule.strength * factor);
      persist();
    },
    deleteRule: (id) => {
      const before = rules.length;
      rules = rules.filter((rule) => rule.id !== id);
      persist();
      return rules.length < before;
    },
    storeSizeBytes: () => store.getStats().memorySizeBytes + Buffer.byteLength(JSON.stringify(rules)),
    retryLoopCount: () => retryCounter.value,
    recordRetry: () => {
      retryCounter.value++;
    },
  };
}
