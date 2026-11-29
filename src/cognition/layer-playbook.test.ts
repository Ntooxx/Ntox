import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PlaybookStore } from "../memory/playbook.js";
import type { EventLogWriter } from "../kernel/event-log.js";
import type { ExecutionEventInput } from "../kernel/execution-event.js";
import { NtoxCognitiveLayer } from "./layer.js";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ntox-layer-playbook-"));
  const playbook = new PlaybookStore({
    path: join(dir, "playbook.json"),
    deltaPath: join(dir, "deltas.jsonl"),
    keyDir: join(dir, "keys"),
  });
  const events: ExecutionEventInput[] = [];
  const writer: EventLogWriter = {
    append(input) {
      events.push(input);
      return {
        ...input,
        stepIndex: events.length - 1,
        recordedAt: "2026-01-01T00:00:00.000Z",
        prevHash: "0".repeat(64),
        hash: "0".repeat(64),
      };
    },
  };
  const layer = new NtoxCognitiveLayer(
    {
      cognitionEnabled: false,
      strategyEnabled: false,
      memoryEnabled: false,
      theoryEnabled: false,
      mistakesEnabled: false,
      storeEnabled: true,
    },
    { playbookStore: playbook, eventLog: writer },
  );
  return { dir, playbook, layer, events };
}

describe("NtoxCognitiveLayer — scored playbook integration", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it.each([false, true])(
    "confirms final prompt inclusion before recording or crediting (included=%s)",
    async (included) => {
      const t = fixture();
      dirs.push(t.dir);
      const bullet = t.playbook.upsertFromCorrection({
        topicKey: "records",
        correction: "Sort records by descending score.",
      }).bullet;
      t.layer.setStoreFlags({ playbookEnabled: true, playbookHoldoutRatio: 0 });
      const context = await t.layer.beforeStep({
        sessionId: "s",
        turnId: "budgeted",
        userMessage: "Sort records by score",
        deferPlaybookActivation: true,
      });
      expect(t.playbook.get(bullet.id)!.injections).toBe(0);
      expect(t.events).toHaveLength(0);
      const finalPrompt = included ? context.prompt : "Only higher priority context survived.";
      context.confirmPrompt!(finalPrompt);
      context.confirmPrompt!(context.prompt); // Confirmation is one-shot, including a discard.
      expect(t.events).toHaveLength(1);
      expect(t.events[0].attribution?.playbookIds).toEqual(included ? [bullet.id] : []);
      expect(t.events[0].attribution?.activeSections?.includes("playbook")).toBe(included);
      await t.layer.afterTurn({
        sessionId: "s",
        turnId: "budgeted",
        userMessage: "Sort records by score",
        assistantResponse: "done",
        objective: 1,
      });
      expect(t.playbook.get(bullet.id)).toMatchObject({ injections: included ? 1 : 0, helpful: included ? 1 : 0 });
    },
  );

  it("stays byte-identical when the playbook is disabled", async () => {
    const t = fixture();
    dirs.push(t.dir);
    const bullet = t.playbook.upsertFromCorrection({
      topicKey: "rules",
      correction: "rules about cache ordering",
    }).bullet;
    const context = await t.layer.beforeStep({
      sessionId: "s",
      turnId: "t1",
      userMessage: "rules about cache ordering",
    });
    expect(context.sections.map((section) => section.name)).not.toContain("playbook");
    expect(context.diagnostics.playbookIncluded).toBe(false);
    expect(t.playbook.get(bullet.id)!.injections).toBe(0);
  });

  it("injects scored bullets, fires the beacon in the event log and credits objective evidence", async () => {
    const t = fixture();
    dirs.push(t.dir);
    const bullet = t.playbook.upsertFromCorrection({
      topicKey: "cache",
      correction: "cache keys need a prefix",
    }).bullet;
    t.layer.setStoreFlags({ playbookEnabled: true, playbookHoldoutRatio: 0 });

    const context = await t.layer.beforeStep({
      sessionId: "s",
      turnId: "t1",
      userMessage: "cache keys need a prefix",
      runId: "run-1",
    });
    expect(context.sections.map((section) => section.name)).toContain("playbook");
    expect(context.diagnostics.playbookIncluded).toBe(true);
    expect(context.diagnostics.playbookHoldout).toBe(false);
    expect(t.playbook.get(bullet.id)!.injections).toBe(1);
    const before = t.events.find((event) => event.kind === "beforeStep")!;
    expect(before.attribution?.playbookIds).toEqual([bullet.id]);
    expect(before.payload.playbookBulletIds).toEqual([bullet.id]);

    const learning = await t.layer.afterTurn({
      sessionId: "s",
      turnId: "t1",
      userMessage: "cache keys need a prefix",
      assistantResponse: "ok",
      objective: 0.9,
      runId: "run-1",
    });
    expect(learning.playbookCredit?.beaconFired).toBe(true);
    expect(t.playbook.get(bullet.id)!.helpful).toBe(1);
  });

  it("routes holdout turns away from learned context without touching counters", async () => {
    const t = fixture();
    dirs.push(t.dir);
    const bullet = t.playbook.upsertFromCorrection({
      topicKey: "cache",
      correction: "cache keys need a prefix",
    }).bullet;
    t.layer.setStoreFlags({ playbookEnabled: true, playbookHoldoutRatio: 1 });

    const held = await t.layer.beforeStep({
      sessionId: "s",
      turnId: "holdout-1",
      userMessage: "cache keys need a prefix",
    });
    expect(held.sections.map((section) => section.name)).not.toContain("playbook");
    expect(held.diagnostics.playbookHoldout).toBe(true);
    expect(t.playbook.get(bullet.id)!.injections).toBe(0);
    expect(t.events.find((event) => event.kind === "beforeStep")!.payload.playbookHoldout).toBe(true);

    const learning = await t.layer.afterTurn({
      sessionId: "s",
      turnId: "holdout-1",
      userMessage: "cache keys need a prefix",
      assistantResponse: "ok",
      objective: 0.9,
    });
    expect(learning.playbookCredit).toBeUndefined();
    expect(t.playbook.get(bullet.id)!.helpful).toBe(0);
  });

  it("does not inject rules on a correction turn (they were stored after the correction)", async () => {
    const t = fixture();
    dirs.push(t.dir);
    const bullet = t.playbook.upsertFromCorrection({
      topicKey: "style",
      correction: "style uses short sentences",
    }).bullet;
    t.layer.setStoreFlags({ playbookEnabled: true, playbookHoldoutRatio: 0 });
    const context = await t.layer.beforeStep({
      sessionId: "s",
      turnId: "correction-turn",
      userMessage: "Actually the style rule is wrong",
      metadata: { skipPlaybook: "true" },
    });
    expect(context.sections.map((section) => section.name)).not.toContain("playbook");
    expect(t.playbook.get(bullet.id)!.injections).toBe(0);
  });

  it("treats a user correction as harmful evidence for injected rules", async () => {
    const t = fixture();
    dirs.push(t.dir);
    const bullet = t.playbook.upsertFromCorrection({
      topicKey: "style",
      correction: "style uses short sentences",
    }).bullet;
    t.layer.setStoreFlags({ playbookEnabled: true, playbookHoldoutRatio: 0 });
    await t.layer.beforeStep({ sessionId: "s", turnId: "t1", userMessage: "style uses short sentences" });
    const learning = await t.layer.afterTurn({
      sessionId: "s",
      turnId: "t1",
      userMessage: "style uses short sentences",
      assistantResponse: "ok",
      correction: { correction: "use long sentences instead", topicKey: "style" },
    });
    expect(learning.playbookCredit?.outcome).toBe("harmful");
    expect(t.playbook.get(bullet.id)!.harmful).toBe(1);
  });
});
