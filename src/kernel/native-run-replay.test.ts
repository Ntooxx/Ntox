import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Agent } from "../core/agent.js";
import type { AgentConfig } from "../core/agent.js";
import { runAgentStream } from "../core/message-handler.js";
import { LLMClient } from "../core/llm.js";
import { ToolRegistry } from "../tools/registry.js";
import { MemoryStore } from "../memory/episodic.js";
import { UserModel } from "../memory/user-model.js";
import { Reflector } from "../meta/reflector.js";
import { MistakeJournal } from "../meta/mistakes.js";
import { SkillExecutor } from "../skills/executor.js";
import { SkillRegistry } from "../skills/registry.js";
import { SkillLibrary } from "../skills/library.js";
import { Analytics } from "../meta/analytics.js";
import { ProactiveEngine } from "../meta/proactive.js";
import { CognitiveKernel } from "../cognition/kernel.js";
import { createEventLogReader, createEventLogWriter } from "./event-log.js";

/**
 * Phase 1 acceptance: drive a real native Agent turn, then replay its durable
 * trace and require a byte-identical event sequence with no tool re-execution.
 */
describe("native run replay", () => {
  it("replays a full native turn from the durable log", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ntox-native-replay-"));
    try {
      const path = join(dir, "events.jsonl");
      const llm = {
        embed: async () => [] as number[],
        embedWithMeta: async () => null as { vector: number[]; model: string } | null,
        stream: async function* () {
          yield { delta: "Replay check complete." };
        },
      } as unknown as LLMClient;
      const registry = new SkillRegistry();
      const config: AgentConfig = {
        llm,
        tools: new ToolRegistry(),
        memory: new MemoryStore(),
        reflector: { reflect: async () => null, setEnabled: () => {} } as unknown as Reflector,
        mistakes: new MistakeJournal(),
        userModel: new UserModel(),
        skillExecutor: new SkillExecutor(registry, new SkillLibrary(), true),
        analytics: new Analytics(),
        proactive: new ProactiveEngine(new Analytics()),
        cognitiveKernel: new CognitiveKernel(registry),
        eventLog: createEventLogWriter(path),
        sessionId: "replay-session",
        systemPrompt: "You are a test agent.",
        memoryEnabled: false,
        memoryRetrievalCount: 5,
        theoryEnabled: false,
        strategyEnabled: false,
        mistakesEnabled: false,
        minConfidence: 0.5,
        maxContextMessages: 40,
        contextTokenBudget: 100_000,
      };
      const agent = new Agent(config);
      const result = await runAgentStream(agent, "Confirm the replay trace is durable.", {});
      expect(result).toBeTruthy();

      const reader = createEventLogReader(path);
      const verification = reader.verify();
      expect(verification.ok).toBe(true);
      const recorded = reader.events(0);
      expect(recorded.length).toBeGreaterThan(0);
      expect(recorded.map((event) => event.kind)).toContain("beforeStep");
      expect(recorded.map((event) => event.kind)).toContain("afterTurn");

      const replayed: unknown[] = [];
      for await (const event of reader.replay(0)) replayed.push(event);
      expect(replayed).toEqual(recorded);

      // Replay is read-only: it cannot append events or invoke any tool.
      const before = reader.events(0);
      expect(before).toEqual(recorded);
      expect(reader.verify().count).toBe(verification.count);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
