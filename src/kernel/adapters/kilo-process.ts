import { spawn, type ChildProcess } from "node:child_process";
import type { EngineStep, ExecutionRuntime, RunHandle, Task } from "../runtime-contract.js";

const KINDS = new Set(["beforeStep", "afterTool", "afterTurn", "modelCall", "procedureCandidate"]);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Strict parser: a child process can never inject arbitrary event fields. */
export function parseEngineStep(line: string): EngineStep | null {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(raw) || typeof raw.kind !== "string" || !KINDS.has(raw.kind)) return null;
  if (typeof raw.sessionId !== "string" || !raw.sessionId) return null;
  const step: EngineStep = { kind: raw.kind as EngineStep["kind"], sessionId: raw.sessionId };
  if (typeof raw.turnId === "string") step.turnId = raw.turnId;
  if (typeof raw.userMessage === "string") step.userMessage = raw.userMessage;
  if (typeof raw.toolName === "string") step.toolName = raw.toolName;
  if (typeof raw.success === "boolean") step.success = raw.success;
  if (typeof raw.error === "string") step.error = raw.error;
  if (typeof raw.assistantResponse === "string") step.assistantResponse = raw.assistantResponse;
  if (Array.isArray(raw.modelCallIds) && raw.modelCallIds.every((id) => typeof id === "string")) {
    step.modelCallIds = raw.modelCallIds as string[];
  }
  if (isRecord(raw.toolCall) && typeof raw.toolCall.name === "string" && isRecord(raw.toolCall.args)) {
    step.toolCall = { name: raw.toolCall.name, args: raw.toolCall.args };
  }
  if (
    isRecord(raw.policyDecision) &&
    typeof raw.policyDecision.allowed === "boolean" &&
    typeof raw.policyDecision.reason === "string"
  ) {
    step.policyDecision = {
      allowed: raw.policyDecision.allowed,
      reason: raw.policyDecision.reason,
      ...(typeof raw.policyDecision.tool === "string" ? { tool: raw.policyDecision.tool } : {}),
    };
  }
  return step;
}

export interface KiloProcessOptions {
  /** Path to a Kilo-compatible headless CLI. Required; never bundled or vendored. */
  command: string;
  args?: string[];
  env?: NodeJS.ProcessEnv;
  task: Task;
}

/**
 * Drive a Kilo-compatible CLI out of process over newline-delimited JSON on
 * stdio. The child only produces lifecycle steps; all policy enforcement and
 * event recording stay in the host process.
 */
export function startKiloProcess(
  runtime: ExecutionRuntime,
  run: RunHandle,
  options: KiloProcessOptions,
): { child: ChildProcess; stderr: string[] } {
  if (!options.command) throw new Error("KILO_CLI_PATH is required; no Kilo engine code is vendored");
  const child = spawn(options.command, [...(options.args ?? []), options.task.id], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, ...(options.env ?? {}) },
  });
  const stderr: string[] = [];
  child.stdout.setEncoding("utf8");
  let buffer = "";
  child.stdout.on("data", (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const step = parseEngineStep(line);
      if (step) runtime.observe(run.runId, step);
    }
  });
  child.stderr?.setEncoding("utf8");
  child.stderr?.on("data", (chunk: string) => stderr.push(chunk));
  const close = (): void => runtime.complete(run.runId);
  child.on("close", close);
  child.on("error", close);
  child.stdin.write(
    `${JSON.stringify({ id: options.task.id, prompt: options.task.prompt, input: options.task.input ?? {} })}\n`,
  );
  child.stdin.end();
  return { child, stderr };
}
