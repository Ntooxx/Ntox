import type { Context } from "@deepseek-ai/cordis";
import type { Agent, PreStepDecision } from "@deepseek-ai/dsh-agent";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import type { ContentBlock, ContextFormed, UserMessage } from "@deepseek-ai/dsh-llm";
import type { Session, SessionEvent } from "@deepseek-ai/dsh-session";
import type { ToolExecution, ToolExecutionResult } from "@deepseek-ai/dsh-tools";
import z from "@deepseek-ai/schemastery";
import { createCognitiveLayer, extractCorrection, isUserCorrection, PlaybookStore } from "ntox/cognition";
import type { CognitiveLayer, CognitiveLayerOptions } from "ntox/cognition";
import type { ExecutionRuntime } from "ntox/kernel";

export const name = "ntox-cognition";

/**
 * DSH v4 session format admits producer-owned source kinds only: the retired
 * catch-all `plugin` kind is rejected on admission. NTOX declares its own kind
 * through the same `MessageSourceMap` merge-extensibility every DSH producer
 * uses, so injected context survives both the 0.1.0-rc.6 types we build against
 * and the 0.2.2-rc.5 runtime that persists sessions as format v4.
 */
export const COGNITION_SOURCE_KIND = "ntox-cognition";

declare module "@deepseek-ai/dsh-llm" {
  interface MessageSourceMap {
    "ntox-cognition": { kind: "ntox-cognition" } & ContextFormed;
  }
}
export const inject = ["agents", "tools"];

export interface Config {
  cognitionEnabled?: boolean;
  memoryEnabled?: boolean;
  theoryEnabled?: boolean;
  mistakesEnabled?: boolean;
  strategyEnabled?: boolean;
  storeEnabled?: boolean;
  memoryRetrievalCount?: number;
  maxToolOutcomesPerTurn?: number;
  /** ACE-style scored playbook. Opt-in; default off so vanilla DSH is unchanged. */
  playbookEnabled?: boolean;
  playbookHoldoutRatio?: number;
  playbookFingerprint?: string;
  playbookMaxBullets?: number;
  playbookCreditThreshold?: number;
}

export const Config: z<Config> = z.object({
  cognitionEnabled: z.boolean().default(true),
  memoryEnabled: z.boolean().default(true),
  theoryEnabled: z.boolean().default(true),
  mistakesEnabled: z.boolean().default(true),
  strategyEnabled: z.boolean().default(true),
  storeEnabled: z.boolean().default(true),
  memoryRetrievalCount: z.number().step(1).min(1).default(5),
  maxToolOutcomesPerTurn: z.number().step(1).min(1).default(20),
  playbookEnabled: z.boolean().default(false),
  playbookHoldoutRatio: z.number().min(0).max(1).default(0.08),
  playbookFingerprint: z.string().default("ntox-playbook-v1"),
  playbookMaxBullets: z.number().step(1).min(1).default(5),
  playbookCreditThreshold: z.number().min(0).max(1).default(0.5),
});

interface TurnState {
  userMessage: string;
  assistantResponse: string;
  correction?: {
    topicKey: string;
    correction: string;
    wrongAnswer?: string;
  };
}

function blocksToText(content: readonly ContentBlock[]): string {
  return content
    .filter((block): block is Extract<ContentBlock, { type: "text" }> => block.type === "text")
    .map((block) => block.text)
    .join("");
}

function latestUserText(messages: readonly UserMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.source.kind === COGNITION_SOURCE_KIND) continue;
    const text = blocksToText(message.content).trim();
    if (text) return text;
  }
  return "";
}

function latestTurn(agent: Agent): number | undefined {
  for (let index = agent.session.events.length - 1; index >= 0; index--) {
    const event = agent.session.events[index];
    if (event.type === "turn/start") return event.data.turn;
  }
  return undefined;
}

function stateKey(sessionId: string, turn: number): string {
  return `${sessionId}:${turn}`;
}

function isRecordArgs(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function correctionFor(userMessage: string, previousAssistantResponse?: string): TurnState["correction"] {
  if (!isUserCorrection(userMessage)) return undefined;
  const assignmentKeys = [...userMessage.matchAll(/\b([a-z][a-z0-9_-]*)\s*=/gi)].map((match) => match[1]);
  const extracted = extractCorrection(userMessage, previousAssistantResponse ?? "");
  return {
    topicKey: assignmentKeys.length > 0 ? assignmentKeys.join(" ") : extracted.topicKey,
    correction: extracted.correction,
    ...(previousAssistantResponse ? { wrongAnswer: previousAssistantResponse } : {}),
  };
}

export function layerOptions(config: Config): CognitiveLayerOptions {
  return {
    cognitionEnabled: config.cognitionEnabled,
    memoryEnabled: config.memoryEnabled,
    theoryEnabled: config.theoryEnabled,
    mistakesEnabled: config.mistakesEnabled,
    strategyEnabled: config.strategyEnabled,
    storeEnabled: config.storeEnabled,
    memoryRetrievalCount: config.memoryRetrievalCount,
    maxToolOutcomesPerTurn: config.maxToolOutcomesPerTurn,
    playbookEnabled: config.playbookEnabled,
    playbookHoldoutRatio: config.playbookHoldoutRatio,
    playbookFingerprint: config.playbookFingerprint,
    playbookMaxBullets: config.playbookMaxBullets,
    playbookCreditThreshold: config.playbookCreditThreshold,
  };
}

export function apply(ctx: Context, config: Config = {}, runtime?: ExecutionRuntime): void {
  // The store is harness-side state under NTOX_DIR; the raw rule file is never exposed
  // to the model as a tool. Created only when the opt-in flag is set.
  const services = config.playbookEnabled === true ? { playbookStore: new PlaybookStore() } : {};
  const layer = createCognitiveLayer(layerOptions(config), services);
  registerCognitiveLayer(ctx, layer, runtime);
}

/**
 * The optional runtime receives the same lifecycle steps the plugin already
 * derives for `beforeStep`/`afterTool`/`afterTurn`. Event shaping, policy gating
 * and recording live in the shared adapter; this plugin only translates.
 */
export function registerCognitiveLayer(ctx: Context, layer: CognitiveLayer, runtime?: ExecutionRuntime): void {
  const turns = new Map<string, TurnState>();
  const toolWork = new Map<string, Promise<void>>();
  const lastAssistantResponses = new Map<string, string>();

  ctx.on("agent/pre-step", async ({ agent, messages, turn, step, signal }, next): Promise<PreStepDecision> => {
    const decision = await next();
    if (decision.kind === "reject" || step !== 1 || signal.aborted) return decision;
    const userMessage = latestUserText(messages);
    if (!userMessage) return decision;
    const turnId = String(turn);
    const context = await layer.beforeStep({
      sessionId: String(agent.id),
      turnId,
      userMessage,
      workspace: agent.session.header.cwd,
      deferPlaybookActivation: true,
    });
    if (signal.aborted) {
      context.confirmPrompt?.("");
      return decision;
    }
    if (context.diagnostics.errors.length > 0) {
      ctx.logger.warn(`ntox-cognition context completed with errors: ${context.diagnostics.errors.join("; ")}`);
    }
    const sessionId = String(agent.id);
    runtime?.observe(`${sessionId}:${turn}`, {
      kind: "beforeStep",
      sessionId,
      turnId,
      userMessage,
      attribution: { activeSections: context.sections.map((section) => section.name) },
    });
    turns.set(stateKey(sessionId, turn), {
      userMessage,
      assistantResponse: "",
      correction: correctionFor(userMessage, lastAssistantResponses.get(sessionId)),
    });
    if (!context.prompt) {
      context.confirmPrompt?.("");
      return decision;
    }
    const cognitiveMessage = createUserMessage({
      content: [{ type: "text", text: context.prompt }],
      source: {
        kind: COGNITION_SOURCE_KIND,
        form: "snapshot",
        sections: context.sections.map((section) => ({ name: section.name, text: section.content })),
      },
    });
    context.confirmPrompt?.(context.prompt);
    return { kind: "enter", messages: [...decision.messages, cognitiveMessage] };
  });

  ctx.on("tools/result", (exec: ToolExecution, result: ToolExecutionResult) => {
    const agent = exec.agent;
    const turn = agent ? latestTurn(agent) : undefined;
    if (!agent || turn === undefined || exec.signal.aborted) return;
    const key = stateKey(String(agent.id), turn);
    const previous = toolWork.get(key) ?? Promise.resolve();
    const next = previous
      .then(async () => {
        const sessionId = String(agent.id);
        await layer.afterTool({
          sessionId,
          turnId: String(turn),
          toolName: exec.name,
          success: !result.isError,
          ...(result.isError ? { error: result.error.message } : {}),
        });
        runtime?.observe(`${sessionId}:${turn}`, {
          kind: "afterTool",
          sessionId,
          turnId: String(turn),
          toolName: exec.name,
          success: !result.isError,
          ...(result.isError ? { error: result.error.message } : {}),
          toolCall: { name: exec.name, args: isRecordArgs(exec.arguments) ? exec.arguments : {} },
        });
      })
      .catch((error: unknown) => {
        ctx.logger.warn(`ntox-cognition tool observer failed: ${String(error)}`);
      });
    toolWork.set(key, next);
  });

  ctx.on("session/event", (session: Session, event: SessionEvent) => {
    if (event.type === "assistant/message") {
      const key = stateKey(String(session.id), event.data.turn);
      const state = turns.get(key);
      if (!state) return;
      const text = blocksToText(event.data.message.content).trim();
      if (text) state.assistantResponse = [state.assistantResponse, text].filter(Boolean).join("\n");
      return;
    }
    if (event.type !== "turn/end") return;
    const key = stateKey(String(session.id), event.data.turn);
    const state = turns.get(key);
    turns.delete(key);
    if (!state) return;
    const finish = async (): Promise<void> => {
      await toolWork.get(key);
      toolWork.delete(key);
      const learning = await layer.afterTurn({
        sessionId: String(session.id),
        turnId: String(event.data.turn),
        userMessage: state.userMessage,
        assistantResponse: state.assistantResponse,
        ...(state.correction ? { correction: state.correction } : {}),
      });
      runtime?.observe(`${String(session.id)}:${event.data.turn}`, {
        kind: "afterTurn",
        sessionId: String(session.id),
        turnId: String(event.data.turn),
        userMessage: state.userMessage,
        assistantResponse: state.assistantResponse,
        attribution: { memoryIds: learning.memoryId ? [learning.memoryId] : [] },
      });
      if (state.assistantResponse) {
        lastAssistantResponses.set(String(session.id), state.assistantResponse);
      }
      if (learning.errors.length > 0) {
        ctx.logger.warn(`ntox-cognition learning completed with errors: ${learning.errors.join("; ")}`);
      }
    };
    void finish().catch((error: unknown) => {
      ctx.logger.warn(`ntox-cognition turn observer failed: ${String(error)}`);
    });
  });
}
