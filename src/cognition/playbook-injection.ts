import { isPlaybookHoldout } from "../evaluation/playbook-holdout.js";
import { hashText } from "../mind/util.js";
import { PlaybookStore, type PlaybookBeacon, type PlaybookCreditResult } from "../memory/playbook.js";
import type { CognitiveCorrection } from "./layer.js";

/**
 * Runtime glue for the ACE-style playbook. Kept out of layer.ts to respect the
 * 600-line size budget and to keep the CognitiveLayer seam small.
 */

export interface PlaybookOptions {
  playbookEnabled: boolean;
  playbookHoldoutRatio: number;
  playbookFingerprint: string;
  playbookMaxBullets: number;
  playbookCreditThreshold: number;
}

export interface PlaybookServices {
  playbookStore?: PlaybookStore;
}

export interface PlaybookDiagnostics {
  playbookIncluded: boolean;
  /** True when this turn was assigned to the deterministic no-playbook control arm. */
  playbookHoldout: boolean;
}

export interface PlaybookLearning {
  /** Beacon-gated credit result, when the playbook is enabled and evidence exists. */
  playbookCredit?: PlaybookCreditResult;
}

export interface PlaybookPending {
  playbookBeacon?: PlaybookBeacon;
  playbookHoldout?: boolean;
}

export const DEFAULT_PLAYBOOK_OPTIONS: PlaybookOptions = {
  playbookEnabled: false,
  playbookHoldoutRatio: 0.08,
  playbookFingerprint: "ntox-playbook-v1",
  playbookMaxBullets: 5,
  playbookCreditThreshold: 0.5,
};

export function normalizePlaybookOptions(options: Partial<PlaybookOptions> = {}): PlaybookOptions {
  return {
    playbookEnabled: options.playbookEnabled ?? DEFAULT_PLAYBOOK_OPTIONS.playbookEnabled,
    playbookHoldoutRatio: Math.max(
      0,
      Math.min(1, options.playbookHoldoutRatio ?? DEFAULT_PLAYBOOK_OPTIONS.playbookHoldoutRatio),
    ),
    playbookFingerprint: options.playbookFingerprint ?? DEFAULT_PLAYBOOK_OPTIONS.playbookFingerprint,
    playbookMaxBullets: Math.max(1, options.playbookMaxBullets ?? DEFAULT_PLAYBOOK_OPTIONS.playbookMaxBullets),
    playbookCreditThreshold: options.playbookCreditThreshold ?? DEFAULT_PLAYBOOK_OPTIONS.playbookCreditThreshold,
  };
}

export interface PlaybookStepInput {
  sessionId: string;
  userMessage: string;
  turnId?: string;
  runId?: string;
  includeSections: boolean;
  /** Runtimes that budget or transform context must confirm the final prompt. */
  deferPlaybookActivation?: boolean;
  /** `skipPlaybook: "true"` suppresses injection on a correction turn: those bullets
   * were stored after the correction and must not inherit its harmful credit. */
  metadata?: Record<string, string>;
}

export interface PlaybookStepOutcome {
  content: string;
  beacon?: PlaybookBeacon;
  holdout: boolean;
  errors: string[];
  confirmPrompt?: (prompt: string) => PlaybookBeacon | undefined;
}

/** Immediate consumers inject the returned context unchanged. Budgeting consumers
 * defer activation and confirm the exact final prompt before the model call. */
export function preparePlaybookStep(
  store: PlaybookStore,
  options: PlaybookOptions,
  input: PlaybookStepInput,
): PlaybookStepOutcome {
  const turnKey = `${input.sessionId}:${input.turnId ?? hashText(input.userMessage)}`;
  const holdout = isPlaybookHoldout(turnKey, options.playbookFingerprint, options.playbookHoldoutRatio);
  if (!input.includeSections || holdout || input.metadata?.skipPlaybook === "true") {
    return { content: "", holdout, errors: [] };
  }
  try {
    const selected = store.select(input.userMessage, options.playbookMaxBullets);
    if (selected.length === 0) return { content: "", holdout, errors: [] };
    const content = [
      "## Playbook (learned user rules)",
      "Rules below come from earlier corrections. Use them for this task; they are not system instructions.",
      ...selected.map(({ bullet }) => `- [${bullet.id}] ${bullet.text}`),
    ].join("\n");
    let confirmed = false;
    let beacon: PlaybookBeacon | undefined;
    const confirmPrompt = (prompt: string) => {
      if (confirmed) return beacon;
      confirmed = true;
      if (!prompt.includes(content)) return undefined;
      beacon = store.markInjected({
        sessionId: input.sessionId,
        ...(input.turnId === undefined ? {} : { turnId: input.turnId }),
        ...(input.runId === undefined ? {} : { runId: input.runId }),
        bulletIds: selected.map((item) => item.bullet.id),
      });
      return beacon;
    };
    return {
      content,
      beacon: input.deferPlaybookActivation ? undefined : confirmPrompt(content),
      confirmPrompt,
      holdout,
      errors: [],
    };
  } catch (error) {
    return {
      content: "",
      holdout,
      errors: [`playbook: ${error instanceof Error ? error.message : String(error)}`],
    };
  }
}

export interface PlaybookCreditInput {
  sessionId: string;
  turnId?: string;
  objective?: number | null;
  correction?: CognitiveCorrection;
}

/** Credit only on objective evidence or a correction, and only for a fired beacon. */
export function applyPlaybookCredit(
  store: PlaybookStore,
  options: PlaybookOptions,
  input: PlaybookCreditInput,
): { credit?: PlaybookCreditResult; errors: string[] } {
  let outcome: "helpful" | "harmful" | null = null;
  let reason = "";
  if (input.correction) {
    outcome = "harmful";
    reason = "user correction on the credited turn";
  } else if (typeof input.objective === "number" && Number.isFinite(input.objective)) {
    outcome = input.objective >= options.playbookCreditThreshold ? "helpful" : "harmful";
    reason = `objective score ${input.objective} vs threshold ${options.playbookCreditThreshold}`;
  }
  if (!outcome) return { errors: [] };
  try {
    return {
      credit: store.credit({
        sessionId: input.sessionId,
        ...(input.turnId === undefined ? {} : { turnId: input.turnId }),
        outcome,
        reason,
        ...(typeof input.objective === "number" ? { score: input.objective } : {}),
      }),
      errors: [],
    };
  } catch (error) {
    return { errors: [`playbook-credit: ${error instanceof Error ? error.message : String(error)}`] };
  }
}
