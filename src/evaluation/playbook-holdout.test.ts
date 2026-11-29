import { describe, expect, it } from "vitest";
import {
  formatPlaybookHoldout,
  isPlaybookHoldout,
  summarizePlaybookHoldout,
  type PlaybookTrial,
} from "./playbook-holdout.js";

describe("playbook holdout", () => {
  it("assigns turns deterministically and disables control at ratio 0", () => {
    const a = isPlaybookHoldout("session:turn-1", "fp-v1", 0.08);
    const b = isPlaybookHoldout("session:turn-1", "fp-v1", 0.08);
    expect(a).toBe(b);
    expect(isPlaybookHoldout("session:turn-1", "fp-v1", 0)).toBe(false);
    expect(typeof isPlaybookHoldout("session:turn-1", "fp-v2", 0.08)).toBe("boolean");
  });

  it("rejects a run whose activation beacon never fired", () => {
    const trials: PlaybookTrial[] = Array.from({ length: 6 }, (_, i) => [
      { taskId: `t${i}`, arm: "playbook" as const, score: 1, beaconFired: false },
      { taskId: `t${i}`, arm: "holdout" as const, score: 0 },
    ]).flat();
    const report = summarizePlaybookHoldout(trials, { runId: "r1" });
    expect(report.verdict).toBe("invalid");
    expect(report.reason).toContain("never fired");
    expect(report.pairedZ).toBeNull();
  });

  it("requires a minimum number of paired beacon trials", () => {
    const trials: PlaybookTrial[] = [
      { taskId: "t1", arm: "playbook", score: 1, beaconFired: true },
      { taskId: "t1", arm: "holdout", score: 0 },
    ];
    const report = summarizePlaybookHoldout(trials, { runId: "r2", minTasks: 5 });
    expect(report.verdict).toBe("insufficient");
    expect(report.pairedTasks).toBe(1);
  });

  it("reports a paired credit with absolute rates, z, CI and cost", () => {
    const playbookScores = [1, 1, 0, 1, 0, 1, 1, 0];
    const trials: PlaybookTrial[] = playbookScores.flatMap((score, i) => [
      { taskId: `t${i}`, arm: "playbook" as const, score, beaconFired: true, costUsd: 0.001 },
      { taskId: `t${i}`, arm: "holdout" as const, score: 0, costUsd: 0.001 },
    ]);
    const report = summarizePlaybookHoldout(trials, { runId: "r3", minTasks: 5 });
    expect(report.verdict).toBe("credited");
    expect(report.playbookRate).toBe(0.625);
    expect(report.holdoutRate).toBe(0);
    expect(report.pairedDelta).toBe(0.625);
    expect(report.pairedZ).toBeGreaterThanOrEqual(1.96);
    expect(report.ci.lower).toBeGreaterThan(0);
    expect(report.costUsd).toBeCloseTo(0.016, 6);
    expect(formatPlaybookHoldout(report).join("\n")).toContain("Paired delta: 0.625");
  });

  it("does not credit a null paired difference", () => {
    const trials: PlaybookTrial[] = Array.from({ length: 8 }, (_, i) => [
      { taskId: `t${i}`, arm: "playbook" as const, score: 0.5, beaconFired: true },
      { taskId: `t${i}`, arm: "holdout" as const, score: 0.5 },
    ]).flat();
    const report = summarizePlaybookHoldout(trials, { runId: "r4", minTasks: 5 });
    expect(report.verdict).toBe("not-significant");
    expect(report.pairedZ).toBe(0);
  });

  it("counts infra failures in the denominator instead of dropping them", () => {
    const trials: PlaybookTrial[] = Array.from({ length: 8 }, (_, i) => [
      { taskId: `t${i}`, arm: "playbook" as const, score: 1, beaconFired: true },
      { taskId: `t${i}`, arm: "holdout" as const, score: 0 },
    ]).flat();
    trials.push({ taskId: "t0", arm: "holdout", score: 0, infraFailure: true });
    const report = summarizePlaybookHoldout(trials, { runId: "r5", minTasks: 5 });
    expect(report.verdict).toBe("invalid");
    expect(report.infraFailures).toBe(1);
  });
});
