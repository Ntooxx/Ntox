import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { assertSelectionSafe, readSealedState } from "./sealed-gate.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function store(): string {
  const dir = mkdtempSync(join(tmpdir(), "ntox-sealed-gate-"));
  dirs.push(dir);
  return dir;
}

function writeStore(dir: string, opts: { scored?: boolean; hashMismatch?: boolean } = {}): void {
  mkdirSync(join(dir, "scored"), { recursive: true });
  const freeze = {
    id: "seal-test",
    scored: opts.scored ?? true,
    decisionsHash: "decisions-abc",
    suiteHash: "suite-abc",
  };
  writeFileSync(join(dir, "freeze.json"), JSON.stringify(freeze), "utf8");
  writeFileSync(
    join(dir, "scored", "seal-test.json"),
    JSON.stringify({
      freezeId: freeze.id,
      decisionsHash: opts.hashMismatch ? "decisions-changed" : freeze.decisionsHash,
      suiteHash: freeze.suiteHash,
      scoredAt: "2026-11-27T00:00:00.000Z",
      scored: true,
      passed: 8,
      total: 8,
    }),
    "utf8",
  );
}

describe("sealed gate", () => {
  it("reports an uninitialised store without reading any task data", () => {
    const state = readSealedState(store());
    expect(state.available).toBe(false);
    expect(state.scored).toBe(false);
    expect(state.reason).toContain("no freeze");
  });

  it("verifies a single completed score against the freeze pins", () => {
    const dir = store();
    writeStore(dir);
    const state = readSealedState(dir);
    expect(state.scored).toBe(true);
    expect(state.freezeId).toBe("seal-test");
    expect(state.report?.passed).toBe(8);
    expect(() => assertSelectionSafe(dir)).toThrow(/already been scored/);
  });

  it("refuses a report whose hash pins changed", () => {
    const dir = store();
    writeStore(dir, { hashMismatch: true });
    const state = readSealedState(dir);
    expect(state.scored).toBe(false);
    expect(state.reason).toContain("hash pins");
  });

  it("does not treat a freeze that was never scored as evidence", () => {
    const dir = store();
    writeStore(dir, { scored: false });
    expect(readSealedState(dir).scored).toBe(false);
    expect(() => assertSelectionSafe(dir)).not.toThrow();
  });
});
