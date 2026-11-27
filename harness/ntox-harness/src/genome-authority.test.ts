import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  evidenceHash,
  signGenomeEvidence,
  verifyGenomeEvidence,
  type GenomeEvidence,
} from "./genome-authority.js";

function keyDir(): string {
  return mkdtempSync(join(tmpdir(), "ntox-genome-keys-"));
}

function evidence(): GenomeEvidence {
  return {
    candidateId: "candidate-1",
    parent: "parent-1",
    contentHash: "content-1",
    verdictRunId: "run-1",
    pairedZ: 2.5,
    failureTaskGain: 0.5,
    retainedTaskDrift: 0,
    admissionMargin: 0.5,
    sealedFreezeId: "seal-1",
    gateResults: { validity: true, activation: true, significance: true },
  };
}

describe("genome authority", () => {
  it("signs and verifies evidence with the harness Ed25519 key", () => {
    const dir = keyDir();
    try {
      const item = evidence();
      const signature = signGenomeEvidence(item, dir);
      expect(signature).toContain("ntox-genome-v1:ed25519:");
      expect(verifyGenomeEvidence(item, signature, dir)).toBe(true);
      expect(evidenceHash(item)).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects tampered evidence and foreign signatures", () => {
    const dir = keyDir();
    try {
      const item = evidence();
      const signature = signGenomeEvidence(item, dir);
      expect(verifyGenomeEvidence({ ...item, admissionMargin: 999 }, signature, dir)).toBe(false);
      expect(verifyGenomeEvidence(item, "not-a-signature", dir)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
