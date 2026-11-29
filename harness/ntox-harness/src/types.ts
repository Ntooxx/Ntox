import type { CognitiveCorrection, EventAttribution, PolicyDecisionAnnotation } from "../../../dist/cognition/index.js";

export interface HarnessCheck {
  target: string;
  type: string;
  passed: boolean;
  detail: string;
}

export interface PreStepInput {
  /** Set when the caller transforms/budgets context; then call result.confirmPrompt. */
  deferPlaybookActivation?: boolean;
  sessionId: string;
  userMessage: string;
  turnId?: string;
  embedding?: number[] | null;
  embeddingModel?: string;
  runId?: string;
  attribution?: Partial<EventAttribution>;
  policyDecision?: PolicyDecisionAnnotation;
  modelCallIds?: string[];
}

export interface ToolResultInput {
  sessionId: string;
  toolName: string;
  success: boolean;
  turnId?: string;
  error?: string;
  durationMs?: number;
  runId?: string;
  attribution?: Partial<EventAttribution>;
  policyDecision?: PolicyDecisionAnnotation;
  modelCallIds?: string[];
}

export interface TurnToolCall {
  name: string;
  success: boolean;
  args?: unknown;
}

export interface TurnEndInput {
  sessionId: string;
  turnId: string;
  userMessage: string;
  assistantResponse: string;
  toolCalls?: TurnToolCall[];
  wasCorrection?: boolean;
  falseSuccess?: boolean;
  correction?: CognitiveCorrection;
  runId?: string;
  attribution?: Partial<EventAttribution>;
  policyDecision?: PolicyDecisionAnnotation;
  modelCallIds?: string[];
}

export interface NtoxHarnessConfig {
  enableProceduralMemory?: boolean;
  workspaceRoot?: string;
  maxCandidateSteps?: number;
  /** ACE-style scored playbook. Opt-in; default off so the vanilla bridge is unchanged. */
  playbookEnabled?: boolean;
  playbookHoldoutRatio?: number;
  playbookFingerprint?: string;
  playbookMaxBullets?: number;
  playbookCreditThreshold?: number;
}

export interface VerificationRequest {
  procedureId: string;
  taskId: string;
  envFingerprint: string;
  checks: HarnessCheck[];
}

export interface VerificationResult {
  ok: boolean;
  state?: string;
  reason?: string;
  signature?: string;
}
