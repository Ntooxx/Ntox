import { isHoldoutFingerprinted } from "./holdout.js";
import { bootstrapCI, mean, stddev, type ConfidenceInterval } from "./stats.js";

/**
 * Causal measurement for the ACE-style playbook.
 *
 * A deterministic subset of turns receives no learned playbook context. The rest
 * receive the scored bullets. Comparison is paired per task, requires the activation
 * beacon to have fired on the playbook arm, and reports absolute rates, paired z, CI
 * and cost. This is the same discipline used by credit.ts and the correction tests;
 * it never turns a raw mean difference into a claim.
 */

export type PlaybookTrialArm = "playbook" | "holdout";

export interface PlaybookTrial {
  taskId: string;
  arm: PlaybookTrialArm;
  score: number;
  /** Must come from the runtime beacon: bullets were actually injected on this trial. */
  beaconFired?: boolean;
  infraFailure?: boolean;
  costUsd?: number;
}

export interface PlaybookHoldoutOptions {
  runId?: string;
  minTasks?: number;
  z?: number;
  seed?: number;
}

export interface PlaybookHoldoutReport {
  runId: string;
  verdict: "credited" | "insufficient" | "not-significant" | "invalid";
  reason: string;
  playbookTasks: number;
  holdoutTasks: number;
  pairedTasks: number;
  beaconFirings: number;
  infraFailures: number;
  playbookRate: number;
  holdoutRate: number;
  pairedDelta: number;
  pairedZ: number | null;
  ci: ConfidenceInterval;
  costUsd: number;
  creditedTaskIds: string[];
}

function seedFrom(runId: string): number {
  let hash = 2166136261;
  for (const char of runId) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Stable control-arm assignment for a turn id. Ratio 0 disables the holdout. */
export function isPlaybookHoldout(turnKey: string, fingerprint: string, ratio: number): boolean {
  return isHoldoutFingerprinted(turnKey, fingerprint, ratio);
}

function emptyReport(runId: string, reason: string, trials: PlaybookTrial[]): PlaybookHoldoutReport {
  const treatment = trials.filter((trial) => trial.arm === "playbook");
  const control = trials.filter((trial) => trial.arm === "holdout");
  return {
    runId,
    verdict: "invalid",
    reason,
    playbookTasks: treatment.length,
    holdoutTasks: control.length,
    pairedTasks: 0,
    beaconFirings: treatment.filter((trial) => trial.beaconFired === true).length,
    infraFailures: trials.filter((trial) => trial.infraFailure).length,
    playbookRate: treatment.length ? mean(treatment.map((t) => t.score)) : 0,
    holdoutRate: control.length ? mean(control.map((t) => t.score)) : 0,
    pairedDelta: 0,
    pairedZ: null,
    ci: { mean: 0, lower: 0, upper: 0, confidence: 0.95, significant: false },
    costUsd: trials.reduce((sum, trial) => sum + (trial.costUsd ?? 0), 0),
    creditedTaskIds: [],
  };
}

/** Paired analysis of a completed holdout run. Rejections carry a reason (E11). */
export function summarizePlaybookHoldout(
  trials: PlaybookTrial[],
  options: PlaybookHoldoutOptions = {},
): PlaybookHoldoutReport {
  const runId = options.runId ?? "playbook-holdout";
  const minTasks = options.minTasks ?? 5;
  const zThreshold = options.z ?? 1.96;
  const treatment = trials.filter((trial) => trial.arm === "playbook");
  const control = trials.filter((trial) => trial.arm === "holdout");
  if (trials.some((trial) => trial.infraFailure)) {
    return emptyReport(runId, "invalid: infra failures must be rerun or counted before analysis", trials);
  }
  const firedIds = treatment.filter((trial) => trial.beaconFired === true).map((trial) => trial.taskId);
  if (firedIds.length === 0) {
    return emptyReport(runId, "invalid: activation beacon never fired on the playbook arm", trials);
  }
  const byControl = new Map(control.map((trial) => [trial.taskId, trial.score]));
  const byTreatment = new Map(treatment.map((trial) => [trial.taskId, trial.score]));
  const creditedTaskIds = [...new Set(firedIds)].filter((id) => byControl.has(id) && byTreatment.has(id)).sort();
  if (creditedTaskIds.length < minTasks) {
    const report = emptyReport(
      runId,
      `insufficient: ${creditedTaskIds.length} paired beacon trials; minimum is ${minTasks}`,
      trials,
    );
    return { ...report, verdict: "insufficient", creditedTaskIds, pairedTasks: creditedTaskIds.length };
  }
  const paired = creditedTaskIds.map((id) => byTreatment.get(id)! - byControl.get(id)!);
  const ci = bootstrapCI(paired, { seed: options.seed ?? seedFrom(runId), iterations: 2000 });
  const sd = stddev(paired);
  const z = sd === 0 ? (ci.mean > 0 ? Number.POSITIVE_INFINITY : 0) : ci.mean / (sd / Math.sqrt(paired.length));
  const base = emptyReport(runId, "", trials);
  const report: PlaybookHoldoutReport = {
    ...base,
    pairedTasks: creditedTaskIds.length,
    pairedDelta: ci.mean,
    pairedZ: z,
    ci,
    creditedTaskIds,
  };
  if (!(z >= zThreshold) || !Number.isFinite(z)) {
    return {
      ...report,
      verdict: "not-significant",
      reason: `paired z=${Number.isFinite(z) ? z.toFixed(3) : String(z)} below ${zThreshold}`,
    };
  }
  return {
    ...report,
    verdict: "credited",
    reason: "activation fired; paired z threshold met; absolute rates and CI reported",
  };
}

export function formatPlaybookHoldout(report: PlaybookHoldoutReport): string[] {
  return [
    `Playbook holdout run: ${report.runId}`,
    `Verdict: ${report.verdict} — ${report.reason}`,
    `Playbook tasks: ${report.playbookTasks}; holdout tasks: ${report.holdoutTasks}; paired: ${report.pairedTasks}`,
    `Activation firings: ${report.beaconFirings}; infra failures: ${report.infraFailures}`,
    `Absolute rates: playbook ${report.playbookRate.toFixed(3)} vs holdout ${report.holdoutRate.toFixed(3)}`,
    `Paired delta: ${report.pairedDelta.toFixed(3)}; z: ${report.pairedZ === null ? "n/a" : report.pairedZ.toFixed(3)}`,
    `95% CI: [${report.ci.lower.toFixed(3)}, ${report.ci.upper.toFixed(3)}]`,
    `Cost USD: ${report.costUsd.toFixed(8)}`,
  ];
}
