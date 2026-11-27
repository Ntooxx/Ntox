import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emptyAttribution, type ExecutionEventInput } from "./execution-event.js";
import { createEventLogReader, createEventLogWriter } from "./event-log.js";

const dirs: string[] = [];
function logPath(): string {
  const dir = mkdtempSync(join(tmpdir(), "ntox-event-log-"));
  dirs.push(dir);
  return join(dir, "events.jsonl");
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function input(kind: ExecutionEventInput["kind"], turnId: string): ExecutionEventInput {
  return {
    runId: "run-test",
    turnId,
    kind,
    payload: { marker: `${kind}:${turnId}` },
    attribution: { ...emptyAttribution(), activeSections: ["strategy"] },
  };
}

describe("durable event log", () => {
  it("appends in order with a verified hash chain", () => {
    const path = logPath();
    const writer = createEventLogWriter(path);
    const first = writer.append(input("beforeStep", "t1"));
    const second = writer.append(input("afterTool", "t1"));
    const third = writer.append(input("afterTurn", "t1"));

    expect([first.stepIndex, second.stepIndex, third.stepIndex]).toEqual([0, 1, 2]);
    expect(second.prevHash).toBe(first.hash);
    expect(third.prevHash).toBe(second.hash);
    expect(createEventLogReader(path).verify()).toEqual({ ok: true, count: 3 });
  });

  it("replays byte-identical recorded events from fromStep without mutating the log", async () => {
    const path = logPath();
    const writer = createEventLogWriter(path);
    for (const kind of ["beforeStep", "afterTool", "afterTurn"] as const) writer.append(input(kind, "t1"));

    const reader = createEventLogReader(path);
    const recorded = reader.events(0);
    const replayed: unknown[] = [];
    for await (const event of reader.replay(0)) replayed.push(event);
    expect(replayed).toEqual(recorded);

    const partial: unknown[] = [];
    for await (const event of reader.replay(2)) partial.push(event);
    expect(partial).toEqual(recorded.slice(2));

    const before = readFileSync(path, "utf8");
    expect(reader.events(0)).toHaveLength(3);
    expect(readFileSync(path, "utf8")).toBe(before);
  });

  it("gives the runtime a write-only capability", () => {
    const writer = createEventLogWriter(logPath());
    expect(typeof writer.append).toBe("function");
    expect("events" in writer).toBe(false);
    expect("replay" in writer).toBe(false);
    expect("verify" in writer).toBe(false);
  });

  it("detects a tampered payload", () => {
    const path = logPath();
    const writer = createEventLogWriter(path);
    writer.append(input("beforeStep", "t1"));
    writer.append(input("afterTool", "t1"));
    const lines = readFileSync(path, "utf8").split("\n");
    lines[0] = lines[0].replace("beforeStep", "afterTurn");
    writeFileSync(path, lines.join("\n"), "utf8");

    const verification = createEventLogReader(path).verify();
    expect(verification.ok).toBe(false);
    expect(verification.firstError).toContain("hash mismatch");
  });

  it("detects truncation even when the remaining chain is valid", () => {
    const path = logPath();
    const writer = createEventLogWriter(path);
    writer.append(input("beforeStep", "t1"));
    writer.append(input("afterTool", "t1"));
    const lines = readFileSync(path, "utf8").split("\n").filter(Boolean);
    writeFileSync(path, `${lines[0]}\n`, "utf8");

    const verification = createEventLogReader(path).verify();
    expect(verification.ok).toBe(false);
    expect(verification.firstError).toContain("head does not match log tail");
  });

  it("refuses to serve events from a tampered trace", () => {
    const path = logPath();
    const writer = createEventLogWriter(path);
    writer.append(input("beforeStep", "t1"));
    writeFileSync(path, readFileSync(path, "utf8").replace("run-test", "run-forged"), "utf8");

    expect(() => createEventLogReader(path).events(0)).toThrow(/integrity failed/);
  });

  it("records deterministic attribution through a cognitive layer", async () => {
    const path = logPath();
    const { NtoxCognitiveLayer } = await import("../cognition/layer.js");
    const layer = new NtoxCognitiveLayer(
      { cognitionEnabled: false, theoryEnabled: false },
      { eventLog: createEventLogWriter(path), runId: "native-run" },
    );

    await layer.beforeStep({
      sessionId: "s1",
      turnId: "t1",
      userMessage: "plan the migration",
      attribution: { predictionIds: ["pred-7"] },
    });
    await layer.afterTool({ sessionId: "s1", turnId: "t1", toolName: "read", success: false, error: "ENOENT" });
    await layer.afterTurn({
      sessionId: "s1",
      turnId: "t1",
      userMessage: "plan the migration",
      assistantResponse: "done",
    });

    const events = createEventLogReader(path).events(0);
    expect(events.map((event) => event.kind)).toEqual(["beforeStep", "afterTool", "afterTurn"]);
    expect(events.every((event) => event.runId === "native-run")).toBe(true);
    expect(events[0].attribution?.predictionIds).toEqual(["pred-7"]);
    expect(events[0].attribution?.activeSections).toContain("strategy");
    expect(events[1].payload.toolName).toBe("read");
    expect(events[2].payload.memoryId).toBeTruthy();
    expect(createEventLogReader(path).verify().ok).toBe(true);
  });
});
