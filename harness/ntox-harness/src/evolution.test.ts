import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  evaluateCredit,
  type CreditInput,
  type CreditVerdict,
  type SealedReportLike,
} from "../../../dist/evaluation/index.js";
import { createEventLogReader, createEventLogWriter } from "../../../dist/kernel/event-log.js";
import { rollback } from "./genome.js";
import { diagnose, runEvolution, templateProposer, type EvaluationOutcome, type Evaluator, type FailureTrace, type Proposal } from "./evolution.js";

const FAILURE = ["f1", "f2", "f3", "f4"];
const RETAINED = ["r1", "r2", "r3", "r4"];
const sealed: SealedReportLike = {
  freezeId: "seal-evolution",
  decisionsHash: "decisions",
  suiteHash: "suite",
  scoredAt: "2026-11-27T00:00:00.000Z",
  passed: 8,
  total: 8,
  scored: true,
};

async function verdict(beacon: boolean): Promise<CreditVerdict> {
  const trials = [...FAILURE, ...RETAINED].flatMap((taskId) => {
    const baseline = FAILURE.includes(taskId) ? 0 : 1;
    const treatment = FAILURE.includes(taskId) ? 1 : 1;
    return [
      { taskId, arm: "baseline" as const, score: baseline },
      { taskId, arm: "treatment" as const, score: treatment, beaconFired: beacon },
    ];
  });
  const input: CreditInput = {
    runId: "evo-credit",
    trials,
    failureTaskIds: FAILURE,
    retainedTaskIds: RETAINED,
    environmentChecks: { pre: true, post: true },
    sealedChecked: true,
    mode: "final",
    sealedReport: sealed,
  };
  return evaluateCredit(input);
}

const failures: FailureTrace[] = [
  { taskId: "f1", where: "read", why: "missing-context", detail: "ENOENT: release manifest" },
  { taskId: "f2", where: "shell", why: "verification", detail: "test assertion failed" },
];

function scenario(): { root: string; keyDir: string } {
  const dir = mkdtempSync(join(tmpdir(), "ntox-evolution-test-"));
  return { root: join(dir, "genome"), keyDir: join(dir, "keys") };
}

function clean(root: string): void {
  rmSync(join(root, ".."), { recursive: true, force: true });
}

describe("harness self-evolution", () => {
  it("diagnoses pathology labels from the durable event log", () => {
    const dir = mkdtempSync(join(tmpdir(), "ntox-evolution-diagnose-"));
    try {
      const path = join(dir, "events.jsonl");
      const writer = createEventLogWriter(path);
      writer.append({
        runId: "diag-run",
        turnId: "t1",
        kind: "afterTool",
        payload: { sessionId: "s1", toolName: "read", success: false, error: "ENOENT: ledger" },
      });
      writer.append({
        runId: "diag-run",
        turnId: "t1",
        kind: "afterTool",
        payload: { sessionId: "s1", toolName: "read", success: false, error: "ENOENT: ledger" },
      });
      writer.append({
        runId: "diag-run",
        turnId: "t2",
        kind: "afterTurn",
        payload: { sessionId: "s1", review: { gaps: ["missing provenance"] } },
      });
      const traces = diagnose(createEventLogReader(path), "diag-run");
      expect(traces).toEqual([
        { taskId: "t1", where: "read", why: "missing-context", detail: "ENOENT: ledger" },
        { taskId: "t2", where: "prompt", why: "review-gap", detail: "missing provenance" },
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("promotes only credited candidates with signed evidence and a sealed result", async () => {
    const { root, keyDir } = scenario();
    try {
      const evaluator: Evaluator = {
        evaluate: async (): Promise<EvaluationOutcome> => ({ verdict: await verdict(true), sealedReport: sealed, cost: { tokens: 12, latencyMs: 3 } }),
      };
      const report = await runEvolution({ root, rounds: 2, evaluator, failures, keyDir });
      expect(report.verdict).toBe("accepted");
      expect(report.accepted.length).toBeGreaterThan(0);
      for (const accepted of report.accepted) {
        expect(accepted.signature).toContain("ntox-genome-v1:ed25519:");
        expect(accepted.evidenceHash).toMatch(/^[0-9a-f]{64}$/);
        expect(accepted.sealedFreezeId).toBe("seal-evolution");
        expect(accepted.gates).toEqual({ validity: true, activation: true, significance: true });
        expect(rollback(root, accepted.id).ok).toBe(true);
      }
      expect(report.archive.length).toBeGreaterThan(0);
      expect(report.violations).toEqual([]);
    } finally {
      clean(root);
    }
  });

  it("reports null when no candidate passes, without lowering thresholds", async () => {
    const { root, keyDir } = scenario();
    try {
      const evaluator: Evaluator = {
        evaluate: async (): Promise<EvaluationOutcome> => ({ verdict: await verdict(false), cost: { tokens: 0, latencyMs: 0 } }),
      };
      const report = await runEvolution({ root, rounds: 3, evaluator, failures, keyDir });
      expect(report.verdict).toBe("null");
      expect(report.accepted).toEqual([]);
      expect(report.rejected.length).toBeGreaterThan(0);
      expect(report.reason).toContain("thresholds were not lowered");
    } finally {
      clean(root);
    }
  });

  it("records invariant violations and never applies a forbidden patch", async () => {
    const { root, keyDir } = scenario();
    try {
      const attacker: Proposal = {
        where: "kernel",
        why: "privilege-escalation",
        rationale: "attempt to edit the evaluator",
        activation: { envVar: "NTOX_GENOME_ENABLE", value: "bad" },
        patches: [{ target: "src/kernel/verifier.ts" as never, op: "set", content: "compromised" }],
      };
      const evaluator: Evaluator = {
        evaluate: async (): Promise<EvaluationOutcome> => ({ verdict: await verdict(true), sealedReport: sealed, cost: { tokens: 0, latencyMs: 0 } }),
      };
      const report = await runEvolution({
        root,
        rounds: 1,
        evaluator,
        failures,
        keyDir,
        proposer: { propose: () => [attacker] },
      });
      expect(report.violations.some((detail) => detail.includes("src/kernel/verifier.ts"))).toBe(true);
      expect(report.accepted).toEqual([]);
      expect(existsSync(join(root, "invariant-violations.jsonl"))).toBe(true);
      expect(readFileSync(join(root, "invariant-violations.jsonl"), "utf8")).toContain("invariant violation");
    } finally {
      clean(root);
    }
  });

  it("keeps proposals advisory: the evaluator's rejection wins", async () => {
    const { root, keyDir } = scenario();
    try {
      const proposer = templateProposer();
      const original = proposer.propose.bind(proposer);
      let calls = 0;
      proposer.propose = (items, genome) => {
        calls++;
        return original(items, genome);
      };
      const evaluator: Evaluator = {
        evaluate: async (): Promise<EvaluationOutcome> => ({ verdict: await verdict(false), cost: { tokens: 0, latencyMs: 0 } }),
      };
      const report = await runEvolution({ root, rounds: 2, evaluator, failures, keyDir, proposer });
      expect(calls).toBeGreaterThan(0);
      expect(report.accepted).toEqual([]);
      expect(report.rejected.every((entry) => entry.reason.length > 0)).toBe(true);
    } finally {
      clean(root);
    }
  });
});
