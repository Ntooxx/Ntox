import { describe, expect, it } from "vitest";
import { evaluateCredit, type CreditInput, type CreditTrial } from "./credit.js";

const FAILURE = ["f1", "f2", "f3", "f4"];
const RETAINED = ["r1", "r2", "r3", "r4"];
const ALL = [...FAILURE, ...RETAINED];

function trials(failure: number, retained: number, beacon = true, infraTask?: string): CreditTrial[] {
  const result: CreditTrial[] = [];
  for (const taskId of ALL) {
    const baseline = FAILURE.includes(taskId) ? 0 : 1;
    const treatment = FAILURE.includes(taskId) ? failure : retained;
    result.push({ taskId, arm: "baseline", score: baseline });
    result.push({
      taskId,
      arm: "treatment",
      score: treatment,
      beaconFired: beacon,
      ...(taskId === infraTask ? { infraFailure: true } : {}),
    });
  }
  return result;
}

function input(overrides: Partial<CreditInput> = {}): CreditInput {
  return {
    runId: "credit-test-run",
    trials: trials(1, 1),
    failureTaskIds: FAILURE,
    retainedTaskIds: RETAINED,
    environmentChecks: { pre: true, post: true },
    sealedChecked: false,
    ...overrides,
  };
}

describe("deterministic credit engine", () => {
  it("credits a real paired gain with all gates passing", async () => {
    const verdict = await evaluateCredit(input());
    expect(verdict.adopted).toBe(true);
    expect(verdict.gateResults).toEqual({ validity: true, activation: true, significance: true });
    expect(verdict.pairedZ!).toBeGreaterThan(1.96);
    expect(verdict.failureTaskGain).toBe(1);
    expect(verdict.retainedTaskDrift).toBe(0);
    expect(verdict.admissionMargin).toBe(1);
    expect(verdict.pairedCI.confidence).toBe(0.95);
    expect(verdict.reason).toBeTruthy();
  });

  it("rejects an inert patch despite a positive raw mean difference", async () => {
    const verdict = await evaluateCredit(input({ trials: trials(1, 1, false) }));
    expect(verdict.treatmentRate).toBeGreaterThan(verdict.baselineRate);
    expect(verdict.adopted).toBe(false);
    expect(verdict.gateResults.activation).toBe(false);
    expect(verdict.reason).toContain("beacon never fired");
  });

  it("rejects a patch whose failure-task gain is below lambda", async () => {
    const verdict = await evaluateCredit(input({ trials: trials(0.05, 1) }));
    expect(verdict.adopted).toBe(false);
    expect(verdict.gateResults.significance).toBe(true);
    expect(verdict.reason).toContain("failure-task gain");
  });

  it("rejects a patch that regresses retained tasks beyond delta", async () => {
    const verdict = await evaluateCredit(input({ trials: trials(1, 0.9) }));
    expect(verdict.adopted).toBe(false);
    expect(verdict.gateResults.significance).toBe(true);
    expect(verdict.reason).toContain("retained-task drift");
  });

  it("fails validity on an unhealthy environment", async () => {
    const verdict = await evaluateCredit(input({ environmentChecks: { pre: false, post: true } }));
    expect(verdict.adopted).toBe(false);
    expect(verdict.gateResults.validity).toBe(false);
    expect(verdict.reason).toContain("environment health check failed");
  });

  it("reruns infra failures twice and still counts them in the denominator", async () => {
    const candidate = input({ trials: trials(1, 1, true, "f4") });
    let reruns = 0;
    const verdict = await evaluateCredit(candidate, {
      rerun: (trial) => {
        reruns++;
        return trial;
      },
    });
    expect(reruns).toBe(2);
    expect(verdict.infraFailures).toBe(1);
    expect(verdict.pairedTasks).toBe(8);
    expect(verdict.adopted).toBe(true);
    expect(verdict.reason).toContain("counted in the denominator");
  });

  it("records a reason for every rejection", async () => {
    const cases = [
      input({ trials: trials(1, 1, false) }),
      input({ trials: trials(0.05, 1) }),
      input({ trials: trials(1, 0.9) }),
      input({ environmentChecks: { pre: false, post: false } }),
      input({ sealedChecked: true }),
      input({ mode: "final" }),
      input({ trials: trials(1, 1).slice(0, 8) }),
    ];
    for (const candidate of cases) {
      const verdict = await evaluateCredit(candidate);
      expect(verdict.adopted).toBe(false);
      expect(verdict.reason.length).toBeGreaterThan(0);
    }
  });

  it("refuses sealed access during selection and requires a sealed report for final adoption", async () => {
    const selection = await evaluateCredit(input({ sealedChecked: true }));
    expect(selection.reason).toContain("sealed test accessed during selection");

    const noReport = await evaluateCredit(input({ mode: "final" }));
    expect(noReport.reason).toContain("final adoption requires");

    const withReport = await evaluateCredit(
      input({
        mode: "final",
        sealedChecked: true,
        sealedReport: {
          freezeId: "seal-test",
          decisionsHash: "abc",
          suiteHash: "def",
          scoredAt: "2026-11-27T00:00:00.000Z",
          passed: 8,
          total: 8,
          scored: true,
        },
      }),
    );
    expect(withReport.adopted).toBe(true);
  });
});
