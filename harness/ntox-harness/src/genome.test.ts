import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyPatches,
  assertMutableTarget,
  baselineGenome,
  ensureGenomeRoot,
  hashGenome,
  readCandidate,
  rollback,
  writeCandidate,
  type CandidateLedger,
} from "./genome.js";

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), "ntox-genome-test-"));
  const root = join(dir, "genome");
  ensureGenomeRoot(root);
  return root;
}

function ledger(id: string): CandidateLedger {
  return {
    id,
    parent: null,
    where: "prompt",
    why: "missing-context",
    touched: ["prompt.txt"],
    activation: { envVar: "NTOX_GENOME_ENABLE", value: id },
    gates: ["validity=true", "activation=true", "significance=true"],
    cost: { tokens: 0, latencyMs: 0 },
    createdAt: "2026-11-27T00:00:00.000Z",
  };
}

describe("harness genome", () => {
  it("accepts only whitelisted mutable targets and logs violations", () => {
    const violations: string[] = [];
    expect(assertMutableTarget("prompt.txt", (detail) => violations.push(detail))).toBe("prompt.txt");
    for (const target of ["src/kernel/verifier.ts", "desktop/index.html", "glyphs/review.cjs", "../secrets.json"]) {
      expect(() => assertMutableTarget(target, (detail) => violations.push(detail))).toThrow(/invariant violation/);
    }
    expect(violations).toHaveLength(4);
  });

  it("applies minimal patches deterministically and version-hashes the result", () => {
    const baseline = baselineGenome();
    const patched = applyPatches(baseline, [
      { target: "prompt.txt", op: "append", content: "\nextra guidance\n" },
      { target: "config.json", op: "set", content: '{"cognitionEnabled":true}\n' },
    ]);
    expect(patched.id).toBe(hashGenome(patched.files));
    expect(patched.id).not.toBe(baseline.id);
    expect(patched.parent).toBe(baseline.id);
    expect(patched.files["prompt.txt"]).toContain("extra guidance");
    expect(applyPatches(baseline, []).id).toBe(baseline.id);
  });

  it("writes a candidate ledger and restores byte-identical files on rollback", () => {
    const root = tempRoot();
    try {
      const state = applyPatches(baselineGenome(), [{ target: "prompt.txt", op: "append", content: "\nv2\n" }]);
      const record = ledger(state.id);
      const { ledgerPath } = writeCandidate(root, state, record);
      expect(readFileSync(ledgerPath, "utf8")).toContain(state.id);

      const restored = rollback(root, state.id);
      expect(restored.ok).toBe(true);
      expect(restored.restored).toHaveLength(4);
      expect(readCandidate(root, state.id).state.id).toBe(state.id);
      for (const file of restored.restored) {
        expect(readFileSync(join(root, "active", file), "utf8")).toBe(state.files[file as keyof typeof state.files]);
      }
    } finally {
      rmSync(join(root, ".."), { recursive: true, force: true });
    }
  });
});
