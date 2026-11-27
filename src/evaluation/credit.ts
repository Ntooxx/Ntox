import { bootstrapCI, mean, pairedDifferences, stddev, type ConfidenceInterval } from "./stats.js";

/**
 * Deterministic credit engine. The model never judges its own improvement:
 * validity, activation and paired significance are computed from recorded trials.
 * Rejections are first-class results (E11) and always carry a reason string.
 */

export interface Thresholds {
  /** Minimum failure-task gain L. */
  lambda: number;
  /** Maximum retained-task drift D_R. */
  delta: number;
  /** Paired z required for credit. */
  z: number;
  /** Minimum paired tasks before a significance claim is allowed. */
  minTasks: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { lambda: 0.1, delta: 0.05, z: 1.96, minTasks: 5 };

export type CreditTrialArm = "baseline" | "treatment";

export interface CreditTrial {
  taskId: string;
  arm: CreditTrialArm;
  score: number;
  beaconFired?: boolean;
  infraFailure?: boolean;
}

export interface SealedReportLike {
  freezeId: string;
  decisionsHash: string;
  suiteHash: string;
  scoredAt: string;
  passed: number;
  total: number;
  scored: true;
}

export interface CreditInput {
  runId: string;
  trials: CreditTrial[];
  failureTaskIds: string[];
  retainedTaskIds: string[];
  environmentChecks: { pre: boolean; post: boolean };
  /** Must be false during selection; sealed data never enters diagnosis or proposal. */
  sealedChecked: boolean;
  mode?: "selection" | "final";
  sealedReport?: SealedReportLike;
  thresholds?: Partial<Thresholds>;
}

export interface GateResults {
  validity: boolean;
  activation: boolean;
  significance: boolean;
}

export interface CreditVerdict {
  runId: string;
  adopted: boolean;
  gateResults: GateResults;
  pairedZ: number | null;
  pairedCI: ConfidenceInterval;
  failureTaskGain: number | null;
  retainedTaskDrift: number | null;
  retentionRatio: number | null;
  admissionMargin: number | null;
  baselineRate: number;
  treatmentRate: number;
  pairedTasks: number;
  infraFailures: number;
  creditedTrials: string[];
  sealedChecked: boolean;
  reason: string;
}

function seedFrom(runId: string): number {
  let hash = 2166136261;
  for (const char of runId) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function reject(input: CreditInput, gates: Partial<GateResults>, reason: string): CreditVerdict {
  const baseline = input.trials.filter((trial) => trial.arm === "baseline");
  const treatment = input.trials.filter((trial) => trial.arm === "treatment");
  return {
    runId: input.runId,
    adopted: false,
    gateResults: {
      validity: gates.validity ?? false,
      activation: gates.activation ?? false,
      significance: gates.significance ?? false,
    },
    pairedZ: null,
    pairedCI: { mean: 0, lower: 0, upper: 0, confidence: 0.95, significant: false },
    failureTaskGain: null,
    retainedTaskDrift: null,
    retentionRatio: null,
    admissionMargin: null,
    baselineRate: baseline.length ? mean(baseline.map((trial) => trial.score)) : 0,
    treatmentRate: treatment.length ? mean(treatment.map((trial) => trial.score)) : 0,
    pairedTasks: 0,
    infraFailures: input.trials.filter((trial) => trial.infraFailure).length,
    creditedTrials: [],
    sealedChecked: input.sealedChecked,
    reason,
  };
}

async function validityGate(
  input: CreditInput,
  rerun: ((trial: CreditTrial) => CreditTrial | Promise<CreditTrial>) | undefined,
): Promise<{ ok: boolean; trials: CreditTrial[]; attempts: number; reason: string }> {
  if (!input.environmentChecks.pre || !input.environmentChecks.post) {
    return {
      ok: false,
      trials: input.trials,
      attempts: 0,
      reason: "validity gate: environment health check failed pre/post run",
    };
  }
  const trials = [...input.trials];
  let attempts = 0;
  for (let index = 0; index < trials.length; index++) {
    let trial = trials[index];
    for (let retry = 0; retry < 2 && trial.infraFailure && rerun; retry++) {
      trial = await rerun(trial);
      attempts++;
    }
    trials[index] = trial;
  }
  const remaining = trials.filter((trial) => trial.infraFailure).length;
  return {
    ok: true,
    trials,
    attempts,
    reason:
      remaining > 0
        ? `validity gate: ${remaining} infra failure(s) counted in the denominator after two reruns`
        : "validity gate: passed",
  };
}

function pairedScores(trials: CreditTrial[], taskIds: string[]): { baseline: number[]; treatment: number[] } {
  const set = new Set(taskIds);
  const baseline = new Map<string, number>();
  const treatment = new Map<string, number>();
  for (const trial of trials) {
    if (!set.has(trial.taskId)) continue;
    const target = trial.arm === "baseline" ? baseline : treatment;
    // A later trial for the same task/arm wins; callers pass one trial per cell.
    target.set(trial.taskId, trial.score);
  }
  const ids = [...set].filter((id) => baseline.has(id) && treatment.has(id)).sort();
  return { baseline: ids.map((id) => baseline.get(id)!), treatment: ids.map((id) => treatment.get(id)!) };
}

function pairedStatistic(
  diffs: number[],
  thresholds: Thresholds,
  runId: string,
): { z: number; ci: ConfidenceInterval } {
  const ci = bootstrapCI(diffs, { seed: seedFrom(runId), iterations: 2000 });
  if (diffs.length === 0) return { z: 0, ci };
  const sd = stddev(diffs);
  const z = sd === 0 ? (mean(diffs) > 0 ? Number.POSITIVE_INFINITY : 0) : mean(diffs) / (sd / Math.sqrt(diffs.length));
  void thresholds;
  return { z, ci };
}

/**
 * Evaluate a candidate. A rerun callback may be async, but the statistical
 * decision itself is deterministic given the trials and seed.
 */
export async function evaluateCredit(
  input: CreditInput,
  options: { rerun?: (trial: CreditTrial) => CreditTrial | Promise<CreditTrial> } = {},
): Promise<CreditVerdict> {
  const thresholds: Thresholds = { ...DEFAULT_THRESHOLDS, ...(input.thresholds ?? {}) };
  const mode = input.mode ?? "selection";

  if (input.sealedChecked && mode === "selection") {
    return reject(input, {}, "sealed test accessed during selection: decision frozen before scoring required (E3/E12)");
  }
  if (mode === "final") {
    const report = input.sealedReport;
    if (!report || !report.scored || !report.freezeId || !report.decisionsHash || !report.suiteHash) {
      return reject(input, {}, "final adoption requires a validated, single-scored sealed report");
    }
    if (report.passed > report.total || report.total <= 0) {
      return reject(input, {}, "sealed report is malformed");
    }
  }

  const validity = await validityGate(input, options.rerun);
  if (!validity.ok) return reject(input, { validity: false }, validity.reason);
  const trials = validity.trials;

  const treatment = trials.filter((trial) => trial.arm === "treatment");
  const fired = treatment.filter((trial) => trial.beaconFired === true).map((trial) => trial.taskId);
  const creditedTrials = [...new Set(fired)].sort();
  if (creditedTrials.length === 0) {
    return reject(
      { ...input, trials },
      { validity: true, activation: false },
      "activation gate: mechanism beacon never fired; raw mean difference is not credited",
    );
  }

  const paired = pairedScores(trials, creditedTrials);
  const diffs = pairedDifferences(paired.baseline, paired.treatment);
  if (diffs.length < thresholds.minTasks) {
    return reject(
      { ...input, trials },
      { validity: true, activation: true, significance: false },
      `significance gate: only ${diffs.length} paired tasks; minimum is ${thresholds.minTasks}`,
    );
  }
  const { z, ci } = pairedStatistic(diffs, thresholds, input.runId);
  const baselineRate = mean(trials.filter((trial) => trial.arm === "baseline").map((trial) => trial.score));
  const treatmentRate = mean(treatment.map((trial) => trial.score));
  if (!(z >= thresholds.z) || !Number.isFinite(z)) {
    return reject(
      { ...input, trials },
      { validity: true, activation: true, significance: false },
      `significance gate: paired z=${Number.isFinite(z) ? z.toFixed(3) : String(z)} below ${thresholds.z}`,
    );
  }

  const failure = pairedScores(
    trials,
    input.failureTaskIds.filter((id) => creditedTrials.includes(id)),
  );
  const retained = pairedScores(trials, input.retainedTaskIds);
  const failureTaskGain = failure.baseline.length ? mean(failure.treatment) - mean(failure.baseline) : null;
  const retainedTaskDrift = retained.baseline.length ? mean(retained.baseline) - mean(retained.treatment) : null;
  const baselineRetainedRate = retained.baseline.length ? mean(retained.baseline) : 0;
  const treatmentRetainedRate = retained.treatment.length ? mean(retained.treatment) : 0;
  const retentionRatio =
    baselineRetainedRate > 0 ? Math.max(0, Math.min(1, treatmentRetainedRate / baselineRetainedRate)) : 0;
  const admissionMargin =
    failureTaskGain === null || retainedTaskDrift === null
      ? null
      : failureTaskGain - (1 - retentionRatio) * thresholds.delta;

  if (failureTaskGain === null || retainedTaskDrift === null || admissionMargin === null) {
    return reject(
      { ...input, trials },
      { validity: true, activation: true, significance: true },
      "two-gate admission: missing failure or retained task pairs",
    );
  }
  if (failureTaskGain < thresholds.lambda) {
    return reject(
      { ...input, trials },
      { validity: true, activation: true, significance: true },
      `two-gate admission: failure-task gain ${failureTaskGain.toFixed(3)} below lambda ${thresholds.lambda}`,
    );
  }
  if (retainedTaskDrift > thresholds.delta) {
    return reject(
      { ...input, trials },
      { validity: true, activation: true, significance: true },
      `two-gate admission: retained-task drift ${retainedTaskDrift.toFixed(3)} above delta ${thresholds.delta}`,
    );
  }
  if (!(admissionMargin > 0)) {
    return reject(
      { ...input, trials },
      { validity: true, activation: true, significance: true },
      `two-gate admission: margin ${admissionMargin.toFixed(3)} does not exceed (1-Z)*delta`,
    );
  }

  return {
    runId: input.runId,
    adopted: true,
    gateResults: { validity: true, activation: true, significance: true },
    pairedZ: z,
    pairedCI: ci,
    failureTaskGain,
    retainedTaskDrift,
    retentionRatio,
    admissionMargin,
    baselineRate,
    treatmentRate,
    pairedTasks: diffs.length,
    infraFailures: trials.filter((trial) => trial.infraFailure).length,
    creditedTrials,
    sealedChecked: input.sealedChecked,
    reason: trials.some((trial) => trial.infraFailure)
      ? `credited: all gates passed; ${trials.filter((trial) => trial.infraFailure).length} infra failure(s) counted in the denominator after two reruns`
      : "credited: validity, activation, paired significance and two-gate admission all passed",
  };
}
