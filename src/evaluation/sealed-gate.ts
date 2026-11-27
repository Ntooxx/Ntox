import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { SealedReportLike } from "./credit.js";

/**
 * Read-only view of the external sealed store. It deliberately exposes no
 * prompts, inputs or answers — only the freeze/report metadata needed to prove
 * that scoring happened once against pinned decisions and a pinned suite.
 */
export const DEFAULT_SEALED_DIR = "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed";

export interface SealedGateState {
  available: boolean;
  freezeId?: string;
  scored: boolean;
  report?: SealedReportLike;
  reason: string;
}

export function readSealedState(store: string = process.env.NTOX_SEALED_DIR ?? DEFAULT_SEALED_DIR): SealedGateState {
  const freezePath = join(store, "freeze.json");
  if (!existsSync(freezePath)) {
    return { available: false, scored: false, reason: "no freeze exists in the sealed store" };
  }
  let freeze: {
    id?: string;
    scored?: boolean;
    decisionsHash?: string;
    suiteHash?: string;
  };
  try {
    freeze = JSON.parse(readFileSync(freezePath, "utf8"));
  } catch {
    return { available: true, scored: false, reason: "malformed freeze record" };
  }
  if (!freeze.id || !freeze.decisionsHash || !freeze.suiteHash) {
    return { available: true, scored: false, reason: "freeze record missing hash pins" };
  }
  const reportPath = join(store, "scored", `${freeze.id}.json`);
  if (!existsSync(reportPath)) {
    return { available: true, freezeId: freeze.id, scored: false, reason: "freeze exists but has not been scored" };
  }
  let report: SealedReportLike;
  try {
    report = JSON.parse(readFileSync(reportPath, "utf8")) as SealedReportLike;
  } catch {
    return { available: true, freezeId: freeze.id, scored: false, reason: "malformed sealed report" };
  }
  if (report.decisionsHash !== freeze.decisionsHash || report.suiteHash !== freeze.suiteHash) {
    return {
      available: true,
      freezeId: freeze.id,
      scored: false,
      reason: "sealed report hash pins do not match freeze",
    };
  }
  if (freeze.scored !== true || report.scored !== true || !report.scoredAt || !report.freezeId) {
    return {
      available: true,
      freezeId: freeze.id,
      scored: false,
      reason: "sealed store does not confirm a single completed score",
    };
  }
  return {
    available: true,
    freezeId: freeze.id,
    scored: true,
    report,
    reason: "sealed score verified against freeze pins",
  };
}

/** Selection code must call this and stop if a sealed score already exists. */
export function assertSelectionSafe(store?: string): void {
  const state = readSealedState(store);
  if (state.scored) {
    throw new Error("selection refused: sealed suite has already been scored for this freeze");
  }
}
