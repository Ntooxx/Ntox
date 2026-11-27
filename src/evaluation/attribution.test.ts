import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { emptyAttribution } from "../kernel/execution-event.js";
import { createEventLogReader, createEventLogWriter } from "../kernel/event-log.js";
import { attributionFidelity, counterfactualAttribution, outcomeFromEvents } from "./attribution.js";

describe("counterfactual attribution", () => {
  it("measures the outcome delta of ablating an annotated step from replay", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ntox-attribution-"));
    try {
      const path = join(dir, "events.jsonl");
      const writer = createEventLogWriter(path);
      const base = { runId: "attr-run", attribution: { ...emptyAttribution() } };
      writer.append({ ...base, turnId: "t1", kind: "beforeStep", payload: { sessionId: "s1" } });
      writer.append({
        ...base,
        turnId: "t1",
        kind: "afterTool",
        payload: { sessionId: "s1", toolName: "read", success: true },
      });
      writer.append({
        ...base,
        turnId: "t1",
        kind: "afterTool",
        payload: { sessionId: "s1", toolName: "grep", success: false },
      });
      writer.append({
        ...base,
        turnId: "t1",
        kind: "afterTurn",
        payload: { sessionId: "s1", assistantResponse: "done" },
      });

      const reader = createEventLogReader(path);
      const before = reader.events(0);
      const result = await counterfactualAttribution(reader, "attr-run", 1);
      expect(result.available).toBe(true);
      expect(result.outcomeFull).toBe(0.5);
      expect(result.outcomeAblated).toBe(0);
      expect(result.delta).toBe(0.5);
      expect(result.reason).toContain("no side effects re-executed");
      expect(reader.events(0)).toEqual(before);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reports attribution as unavailable when replay is absent", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ntox-attribution-unavailable-"));
    try {
      const reader = createEventLogReader(join(dir, "missing.jsonl"));
      const result = await counterfactualAttribution(reader, "run", 0, { replayAvailable: false });
      expect(result.available).toBe(false);
      expect(result.delta).toBeNull();
      expect(result.reason).toContain("does not support replay");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("compares an attribution ranking with an independent judge", () => {
    const perfect = attributionFidelity(["a", "b", "c"], ["a", "b", "c"]);
    expect(perfect.available).toBe(true);
    expect(perfect.rankCorrelation).toBe(1);
    expect(perfect.top1Agreement).toBe(true);

    const partial = attributionFidelity(["a", "b", "c"], ["b", "a", "c"]);
    expect(partial.available).toBe(true);
    expect(partial.rankCorrelation).toBeLessThan(1);
    expect(partial.top1Agreement).toBe(false);

    const disjoint = attributionFidelity(["a"], ["z"]);
    expect(disjoint.available).toBe(false);
    expect(outcomeFromEvents([])).toBe(0);
  });
});
