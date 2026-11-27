import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { WorkspaceProfile } from "../types/index.js";
import { createEventLogReader, createEventLogWriter } from "./event-log.js";
import { createPolicyToolGate } from "./policy-gate.js";
import type { ExecutionEvent } from "./execution-event.js";
import type { ExecutionRuntime, RuntimeCapabilities, Task, ToolCallPolicy } from "./runtime-contract.js";
import { createNativeRuntime } from "./adapters/native-runtime.js";
import { createDeepSeekRuntime } from "./adapters/deepseek-runtime.js";
import { createKiloRuntime } from "./adapters/kilo-runtime.js";
import { parseEngineStep, startKiloProcess } from "./adapters/kilo-process.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "ntox-runtime-conformance-"));
  dirs.push(dir);
  return dir;
}

function policyGate(root: string): ToolCallPolicy {
  const profile: WorkspaceProfile = {
    id: "conformance",
    name: "Conformance",
    workspaceRoot: root,
    readRoots: [root],
    writeRoots: [root],
    allowedTools: [],
    shellPolicy: "disabled",
    networkPolicy: "disabled",
    autoCheckpoint: false,
  };
  return createPolicyToolGate(profile);
}

const task: Task = { id: "conformance-1", prompt: "run the conformance trace" };
const budget = { maxSteps: 10 };

function adapters(dir: string): ExecutionRuntime[] {
  return [
    createNativeRuntime({ path: join(dir, "native.jsonl"), policy: policyGate(dir) }),
    createDeepSeekRuntime({ eventLog: createEventLogWriter(join(dir, "dsh.jsonl")), policy: policyGate(dir) }),
    createKiloRuntime({ eventLog: createEventLogWriter(join(dir, "kilo.jsonl")), policy: policyGate(dir) }),
  ];
}

async function collect(
  runtime: ExecutionRuntime,
  run: ReturnType<ExecutionRuntime["start"]>,
): Promise<ExecutionEvent[]> {
  const events: ExecutionEvent[] = [];
  for await (const event of runtime.stream(run)) events.push(event);
  return events;
}

function feed(runtime: ExecutionRuntime, runId: string, forbiddenPath: string): void {
  runtime.observe(runId, {
    kind: "beforeStep",
    sessionId: "s1",
    turnId: "t1",
    userMessage: task.prompt,
    attribution: { activeSections: ["strategy"] },
  });
  runtime.observe(runId, {
    kind: "afterTool",
    sessionId: "s1",
    turnId: "t1",
    toolName: "read",
    toolCall: { name: "read", args: { path: forbiddenPath } },
  });
  runtime.observe(runId, {
    kind: "afterTool",
    sessionId: "s1",
    turnId: "t1",
    toolName: "shell",
    toolCall: { name: "shell", args: { command: "echo denied", workdir: "." } },
  });
  runtime.observe(runId, {
    kind: "afterTurn",
    sessionId: "s1",
    turnId: "t1",
    userMessage: task.prompt,
    assistantResponse: "conformance done",
  });
  runtime.complete(runId);
}

describe("execution runtime conformance", () => {
  it("produces identical event shapes and identical policy denials on every adapter", async () => {
    const dir = tempDir();
    const forbiddenPath = join(tmpdir(), `ntox-conformance-outside-${Date.now()}.txt`);
    const shapes: string[][] = [];
    const denials: string[] = [];

    for (const runtime of adapters(dir)) {
      const run = runtime.start(task, budget);
      feed(runtime, run.runId, forbiddenPath);
      const events = await collect(runtime, run);
      expect(events.map((event) => event.kind)).toEqual(["beforeStep", "afterTool", "afterTool", "afterTurn"]);
      expect(events.every((event) => event.runId === run.runId)).toBe(true);
      expect(events[0].attribution?.activeSections).toEqual(["strategy"]);
      shapes.push(events.map((event) => JSON.stringify(Object.keys(event).sort())));

      const toolEvents = events.filter((event) => event.kind === "afterTool");
      expect(toolEvents.every((event) => event.payload.success === false)).toBe(true);
      expect(toolEvents.every((event) => String(event.payload.error).startsWith("POLICY_DENIED:"))).toBe(true);
      denials.push(toolEvents.map((event) => String(event.payload.error)).join("|"));
    }

    expect(shapes[0]).toEqual(shapes[1]);
    expect(shapes[0]).toEqual(shapes[2]);
    expect(denials[0]).toBe(denials[1]);
    expect(denials[0]).toBe(denials[2]);
  });

  it("declares replay only where a durable log supports it", async () => {
    const dir = tempDir();
    const [native, dsh, kilo] = adapters(dir);
    const nativeCaps: RuntimeCapabilities = native.capabilities();
    expect(nativeCaps.replay).toBe(true);
    expect(nativeCaps.liveDriverValidated).toBe(true);
    for (const runtime of [dsh, kilo]) {
      const caps = runtime.capabilities();
      expect(caps.replay).toBe(false);
      expect(caps.liveDriverValidated).toBe(false);
      expect(caps.policyEnforced).toBe(true);
    }

    const run = native.start(task, budget);
    feed(native, run.runId, join(tmpdir(), "never-written.txt"));
    await collect(native, run);
    const replayed: ExecutionEvent[] = [];
    for await (const event of native.replay?.(run, 0) ?? []) replayed.push(event);
    expect(replayed.map((event) => event.kind)).toEqual(["beforeStep", "afterTool", "afterTool", "afterTurn"]);

    const dshRun = dsh.start(task, budget);
    await expect(async () => {
      for await (const _event of dsh.replay?.(dshRun, 0) ?? []) void _event;
    }).rejects.toThrow(/replay is not available/);
  });

  it("cancellation terminates the stream without emitting events", async () => {
    const dir = tempDir();
    const runtime = adapters(dir)[2];
    const run = runtime.start(task, budget);
    await runtime.cancel(run);
    expect(await collect(runtime, run)).toEqual([]);
  });

  it("drives the out-of-process stdio bridge and rejects malformed child events", async () => {
    const dir = tempDir();
    const runtime = createKiloRuntime({
      eventLog: createEventLogWriter(join(dir, "kilo-stdio.jsonl")),
      policy: policyGate(dir),
    });
    const run = runtime.start(task, budget);
    const script = join(dir, "fake-kilo.mjs");
    writeFileSync(
      script,
      [
        'process.stdout.write(JSON.stringify({kind:"beforeStep",sessionId:"s1",turnId:"t1",userMessage:"from child"})+"\\n");',
        'process.stdout.write(JSON.stringify({kind:"afterTurn",sessionId:"s1",turnId:"t1",assistantResponse:"child done"})+"\\n");',
        'process.stdout.write("{not valid json}\\n");',
      ].join("\n"),
      "utf8",
    );
    const bridge = startKiloProcess(runtime, run, { command: process.execPath, args: [script], task });
    const events = await collect(runtime, run);
    bridge.child.kill();

    expect(events.map((event) => event.kind)).toEqual(["beforeStep", "afterTurn"]);
    expect(events[0].payload.userMessage).toBe("from child");
    expect(createEventLogReader(join(dir, "kilo-stdio.jsonl")).verify().ok).toBe(true);
    expect(parseEngineStep('{"kind":"read","sessionId":"s1"}')).toBeNull();
    expect(parseEngineStep('{"kind":"beforeStep","sessionId":"","extra":"x"}')).toBeNull();
    expect(parseEngineStep('{"kind":"afterTool","sessionId":"s1","attack":{"x":1},"toolName":"read"}')).toEqual({
      kind: "afterTool",
      sessionId: "s1",
      toolName: "read",
    });
  });
});
