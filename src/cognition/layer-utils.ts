import { randomUUID } from "node:crypto";
import type { EmbeddedVector } from "../memory/embedding-service.js";
import type { Episode } from "../types/index.js";
import type { CognitiveContextSection, CognitiveToolResult, CognitiveTurnResult } from "./layer.js";

/** Pure helpers extracted from layer.ts to keep the lifecycle seam within the size budget. */

export function errorMessage(scope: string, error: unknown): string {
  return `${scope}: ${error instanceof Error ? error.message : String(error)}`;
}

export function turnKey(sessionId: string, turnId?: string): string {
  return `${sessionId}:${turnId ?? "active"}`;
}

export function renderPrompt(sections: CognitiveContextSection[]): string {
  if (sections.length === 0) return "";
  return `## NTOX Cognitive Context\n\n${sections.map((section) => section.content.trim()).join("\n\n")}`;
}

export function createEpisode(
  turn: CognitiveTurnResult,
  userMessage: string,
  embedded: EmbeddedVector | null,
): Episode {
  return {
    id: `turn_${randomUUID().slice(0, 8)}`,
    timestamp: Date.now(),
    sessionId: turn.sessionId,
    userMessage,
    assistantResponse: turn.assistantResponse,
    summary: userMessage.replace(/\s+/g, " ").trim().slice(0, 120),
    embedding: embedded?.vector ?? [],
    ...(embedded ? { embeddingModel: embedded.model } : {}),
  };
}

export function renderToolRecovery(failures: CognitiveToolResult[]): string {
  const lines = failures.map((failure) => {
    const detail = failure.error ? `: ${failure.error.slice(0, 240)}` : "";
    return `- ${failure.toolName} failed${detail}\n  Next step: ${nextToolRecoveryStep(failure)}`;
  });
  return `## Tool Recovery Guidance\n${lines.join("\n")}`;
}

function nextToolRecoveryStep(failure: CognitiveToolResult): string {
  const error = `${failure.error ?? ""} ${Object.values(failure.metadata ?? {}).join(" ")}`.toLowerCase();
  if (/enoent|no such file|cannot find path|not found/.test(error)) {
    return "Verify the path or discover the file before retrying.";
  }
  if (/permission|access denied|eperm|eacces/.test(error)) {
    return "Check permissions or choose an allowed location before retrying.";
  }
  if (/timeout|timed out|aborted/.test(error)) {
    return "Retry with a narrower command or inspect partial output first.";
  }
  if (/parsererror|commandnotfound|not recognized|syntax/.test(error)) {
    return "Correct the command syntax for this shell before retrying.";
  }
  if (/test|assert|expect|failed/.test(error)) {
    return "Inspect the failing assertion or logs, then change the smallest relevant code path.";
  }
  return "Change inputs or use a fallback; do not repeat the same call unchanged.";
}
