import { describe, expect, it } from "vitest";
import { clusterEpisodes, consolidate, createMemoryStore, epistemicGate, type EpisodeLike } from "./physiology.js";

describe("epistemic retrieval gate", () => {
  it("retrieves only when expected gain exceeds cost", () => {
    const available = { episodic: 5, semantic: 2, procedural: 0 };
    const high = epistemicGate({ query: "q", uncertainty: 0.9, available, retrievalCost: 0.2 });
    expect(high.retrieve).toBe(true);
    expect(high.tier).toBe("episodic");
    expect(high.expectedGain).toBeCloseTo(0.9);

    const low = epistemicGate({ query: "q", uncertainty: 0.1, available, retrievalCost: 0.2 });
    expect(low.retrieve).toBe(false);
    expect(low.tier).toBeNull();
    expect(low.reason).toContain("does not exceed");
  });

  it("selects the populated tier and never invents a tier", () => {
    const semantic = epistemicGate({
      query: "q",
      uncertainty: 1,
      available: { episodic: 0, semantic: 4, procedural: 0 },
      retrievalCost: 0.1,
    });
    expect(semantic.tier).toBe("semantic");
    const empty = epistemicGate({
      query: "q",
      uncertainty: 1,
      available: { episodic: 0, semantic: 0, procedural: 0 },
      retrievalCost: 0,
    });
    expect(empty.retrieve).toBe(false);
  });
});

describe("sleep consolidation", () => {
  function seeded(): ReturnType<typeof createMemoryStore> {
    const store = createMemoryStore();
    store.addEpisode("the ledger verification failed for harbor");
    store.addEpisode("the ledger verification failed for cedar");
    store.addEpisode("ledger verification timeout on ember");
    store.addEpisode("unrelated shopping list entry");
    return store;
  }

  it("clusters on shared tokens and ignores singletons", () => {
    const episodes: EpisodeLike[] = seeded().episodes();
    const clusters = clusterEpisodes(episodes, 2);
    expect(clusters.length).toBe(1);
    expect(clusters[0].length).toBeGreaterThanOrEqual(2);
  });

  it("does not run before the pre-registered interval", () => {
    const report = consolidate({ store: seeded(), intervalTasks: 4, completedTasks: 2 });
    expect(report.ran).toBe(false);
    expect(report.episodesDeleted).toBe(0);
    expect(report.reason).toContain("not due");
  });

  it("distils a rule, deletes clustered episodes and records store size", () => {
    const store = seeded();
    const before = store.storeSizeBytes();
    const report = consolidate({ store, intervalTasks: 4, completedTasks: 8 });
    expect(report.ran).toBe(true);
    expect(report.clusters).toBeGreaterThan(0);
    expect(report.rulesPromoted).toBeGreaterThan(0);
    expect(report.episodesDeleted).toBeGreaterThanOrEqual(2);
    expect(store.rules().length).toBeGreaterThan(0);
    expect(report.storeSizeBytes).toBeLessThan(before);
  });

  it("decays and deletes rules that stop being used", () => {
    const store = createMemoryStore();
    store.upsertRule("verify the ledger before retrying", ["ep_1"]);
    const report = consolidate({
      store,
      intervalTasks: 1,
      completedTasks: 3,
      decayFactor: 0.05,
      minStrength: 0.9,
    });
    expect(report.rulesDecayed).toBe(1);
    expect(report.rulesDeleted).toBe(1);
    expect(store.rules()).toEqual([]);
  });
});
