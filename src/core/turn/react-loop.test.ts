import { describe, expect, it, vi } from "vitest";
import type { LLMClient } from "../llm.js";
import type { AgentCallbacks, AgentConfig } from "../agent.js";
import type { ToolExecContext } from "./tool-executor.js";
import type { TurnRuntime } from "./turn-types.js";
import { runReactLoop, type ReactLoopInput } from "./react-loop.js";
import { allowsAgenticContinuation, isCompleteAnswer } from "./turn-helpers.js";
import type { RoutingDecision } from "../../evaluation/routing.js";

function makeRouting(route: "direct" | "agentic"): RoutingDecision {
  return {
    mode: route,
    route,
    confidence: 0.9,
    signals: { freshness: false, research: false, memory: false, action: false },
    reasons: [],
    suppressSearch: route === "direct",
    suppressCognitiveSections: route === "direct",
    suppressTools: route === "direct",
  };
}

function makeInput(responses: string[][], route: "direct" | "agentic"): ReactLoopInput & { streamCalls: () => number } {
  let streamCount = 0;
  const llm = {
    stream: async function* () {
      streamCount++;
      for (const delta of responses[Math.min(streamCount - 1, responses.length - 1)]) {
        yield { delta };
      }
    },
  } as unknown as LLMClient;
  const cfg = {
    llm,
    sessionId: "test-session",
    cognitiveKernel: { isEnabled: () => false },
    tools: { get: () => undefined },
    mistakesEnabled: false,
    modelCritiqueEnabled: false,
  } as unknown as AgentConfig;
  const callbacks: AgentCallbacks = {
    onToken: vi.fn(),
    onIntermediate: vi.fn(),
    onToolCall: vi.fn(),
    onToolResult: vi.fn(),
    onUsage: vi.fn(),
    onThinking: vi.fn(),
  };
  const runtime = {
    falseSuccessRetriesThisSession: 3,
    falseSuccessThisTurn: false,
    toolOutcomes: [],
  } as unknown as TurnRuntime;
  const toolExec = {} as ToolExecContext;
  const input: ReactLoopInput = {
    cfg,
    callbacks,
    options: {},
    userInput: "test",
    messages: [],
    fullSystemPrompt: "",
    openaiTools: [{ function: { name: "read" } }] as ReactLoopInput["openaiTools"],
    toolContext: {},
    responseMode: "complex-reasoning",
    toolExec,
    runtime,
    trace: null,
    routing: makeRouting(route),
    finishTrace: vi.fn(),
    commitTurn: vi.fn(),
    pushMessage: vi.fn(),
    postTurn: vi.fn().mockResolvedValue(undefined),
    saveSession: vi.fn(),
  };
  return { ...input, streamCalls: () => streamCount };
}

async function drain(input: ReactLoopInput): Promise<string[]> {
  const chunks: string[] = [];
  for await (const chunk of runReactLoop(input)) chunks.push(chunk);
  return chunks;
}

describe("turn loop guards", () => {
  it("detects complete answers and non-agentic routes", () => {
    expect(isCompleteAnswer("Lua tables map keys to values.")).toBe(true);
    expect(isCompleteAnswer("I will create the file now.")).toBe(false);
    expect(isCompleteAnswer("")).toBe(false);
    expect(allowsAgenticContinuation("agentic")).toBe(true);
    expect(allowsAgenticContinuation("direct")).toBe(false);
  });

  it("stops after one answer on a non-agentic route", async () => {
    const input = makeInput([["I will create the file now."], ["Done."]], "direct");
    const chunks = await drain(input);
    expect(input.streamCalls()).toBe(1);
    expect(chunks.join("")).toBe("I will create the file now.");
  });

  it("isolates intermediate deltas from the final answer", async () => {
    const input = makeInput([["part one ", "part two."]], "agentic");
    const chunks = await drain(input);
    const callbacks = input.callbacks as AgentCallbacks & {
      onToken: ReturnType<typeof vi.fn>;
      onIntermediate: ReturnType<typeof vi.fn>;
    };
    expect(callbacks.onIntermediate).toHaveBeenCalledTimes(2);
    expect(callbacks.onToken).toHaveBeenCalledTimes(1);
    expect(callbacks.onToken).toHaveBeenCalledWith("part one part two.");
    expect(chunks.join("")).toBe("part one part two.");
  });

  it("activates deferred tools mid-turn via activate_tools and records tokenUsage", async () => {
    const seenToolSets: string[][] = [];
    let step = 0;
    const llm = {
      stream: async function* (_msgs: unknown[], _sys: string, tools: { function: { name: string } }[]) {
        step++;
        seenToolSets.push(tools.map((t) => t.function.name));
        if (step === 1) {
          yield {
            delta: "",
            toolCalls: [{ id: "tc_1", name: "activate_tools", arguments: '{"names":["plan"]}' }],
            usage: { inputTokens: 100, outputTokens: 10, cost: 0.001, cachedTokens: 40 },
          };
          return;
        }
        yield {
          delta: "Plan ready.",
          usage: { inputTokens: 120, outputTokens: 5, cost: 0.001, cachedTokens: 80 },
        };
      },
    } as unknown as LLMClient;
    const base = makeInput([["unused"]], "agentic");
    base.cfg = { ...base.cfg, llm, compactRuntimeEnabled: true, scopedToolsEnabled: true } as AgentConfig;
    const allOpenAITools = [
      { type: "function" as const, function: { name: "read", description: "read", parameters: {} } },
      { type: "function" as const, function: { name: "plan", description: "plan", parameters: {} } },
    ];
    base.openaiTools = [
      allOpenAITools[0],
      { type: "function" as const, function: { name: "activate_tools", description: "activate", parameters: {} } },
    ];
    base.allOpenAITools = allOpenAITools;
    base.trace = {
      startedAt: Date.now(),
      userInput: "test",
      memoryRecallCount: 0,
      searchUsed: false,
      toolCalls: [],
      policyDecisions: [],
      checkpointIds: [],
      retries: 0,
      injectionWarnings: [],
    };
    const chunks = await drain(base);
    expect(chunks.join("")).toBe("Plan ready.");
    expect(seenToolSets[0]).toEqual(["read", "activate_tools"]);
    expect(seenToolSets[1]).toEqual(["read", "plan"]);
    expect(base.trace.tokenUsage?.llmCalls).toBe(2);
    expect(base.trace.tokenUsage?.cachedTokens).toBe(120);
  });
});
