import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "../../../dist/memory/episodic.js";
import { MistakeJournal } from "../../../dist/meta/mistakes.js";
import { ProcedureStore } from "../../../dist/memory/procedure-store.js";
import { createEventLogReader, createEventLogWriter } from "../../../dist/kernel/event-log.js";
import { NtoxHarnessBridge } from "./bridge.js";

/** The harness seam must emit the same durable event schema as the native layer. */
describe("bridge durable events", () => {
  it("records the full harness lifecycle into the hash-chained log", async () => {
    const suffix = Date.now().toString(36);
    const path = join(process.env.NTOX_DIR!, `bridge-events-${suffix}.jsonl`);
    const store = new ProcedureStore({ path: join(process.env.NTOX_DIR!, `bridge-events-proc-${suffix}.json`) });
    const memory = new MemoryStore();
    const mistakes = new MistakeJournal();
    memory.clearAll();
    mistakes.clearAll();

    const bridge = new NtoxHarnessBridge(
      { enableProceduralMemory: true },
      { memory, mistakes, procedureStore: store, eventLog: createEventLogWriter(path), runId: "harness-run" },
    );
    await bridge.preStep({ sessionId: "s1", turnId: "t1", userMessage: "verify the harbor ledger procedure" });
    await bridge.onToolResult({ sessionId: "s1", turnId: "t1", toolName: "read", success: true });
    const outcome = await bridge.onTurnEnd({
      sessionId: "s1",
      turnId: "t1",
      userMessage: "verify the harbor ledger procedure",
      assistantResponse: "done",
      toolCalls: [
        { name: "read", success: true, args: { path: "/tmp/ledger" } },
        { name: "grep", success: true, args: { pattern: "total" } },
      ],
    });
    expect(outcome.candidate?.proposed).toBe(true);

    const reader = createEventLogReader(path);
    expect(reader.verify()).toEqual({ ok: true, count: 4 });
    expect(reader.events(0).map((event) => event.kind)).toEqual([
      "beforeStep",
      "afterTool",
      "afterTurn",
      "procedureCandidate",
    ]);
    expect(reader.events(0).every((event) => event.runId === "harness-run")).toBe(true);
    expect(reader.events(0)[3].attribution?.procedureIds).toEqual([outcome.candidate!.procedureId]);

    const replayed: unknown[] = [];
    for await (const event of reader.replay(0)) replayed.push(event);
    expect(replayed).toEqual(reader.events(0));
  });
});
