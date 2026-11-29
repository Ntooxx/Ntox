import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PlaybookStore } from "../../../dist/memory/playbook.js";
import {
  signPlaybookEvidence,
  verifyAndPromoteBullet,
  type VerifyAndPromoteBulletInput,
} from "./playbook-authority.js";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ntox-playbook-authority-"));
  const keyDir = join(dir, "keys");
  const store = new PlaybookStore({
    path: join(dir, "playbook.json"),
    deltaPath: join(dir, "deltas.jsonl"),
    keyDir,
  });
  const bullet = store.upsertFromCorrection({ topicKey: "promotion", correction: "promotion rules need a beacon" }).bullet;
  return {
    dir,
    keyDir,
    store,
    bullet,
    base: (overrides: Partial<VerifyAndPromoteBulletInput> = {}): VerifyAndPromoteBulletInput => ({
      store,
      bulletId: bullet.id,
      taskId: "task-1",
      envFingerprint: "env-1",
      checkOutputs: [{ target: "probe", type: "exact", passed: true, detail: "ok" }],
      creditedBeacons: 2,
      keyDir,
      ...overrides,
    }),
  };
}

describe("harness playbook authority", () => {
  it("signs and promotes only with passing checks and credited beacons", () => {
    const t = fixture();
    try {
      const signature = signPlaybookEvidence(
        {
          bulletId: t.bullet.id,
          bulletVersion: t.bullet.version,
          bulletHash: "sha256:test",
          helpful: 0,
          harmful: 0,
          creditedBeacons: 2,
          taskId: "task-1",
          envFingerprint: "env-1",
          checkOutputs: [],
          timestamps: [1],
        },
        t.keyDir,
      );
      expect(signature).toContain("ntox-playbook-v1:ed25519:");

      const result = verifyAndPromoteBullet(t.base());
      expect(result.ok).toBe(true);
      expect(t.store.get(t.bullet.id)!.state).toBe("active");
      expect(verifyAndPromoteBullet(t.base())).toEqual({ ok: false, reason: 'state "active" cannot be promoted' });
    } finally {
      rmSync(t.dir, { recursive: true, force: true });
    }
  });

  it("rejects failed checks and uncredited candidates", () => {
    const t = fixture();
    try {
      const failed = verifyAndPromoteBullet(
        t.base({ checkOutputs: [{ target: "probe", type: "exact", passed: false, detail: "nope" }] }),
      );
      expect(failed.ok).toBe(false);
      expect(failed.reason).toContain("checks did not all pass");
      const uncredited = verifyAndPromoteBullet(t.base({ creditedBeacons: 0 }));
      expect(uncredited.ok).toBe(false);
      expect(uncredited.reason).toContain("credited beacon");
      expect(t.store.get(t.bullet.id)!.state).toBe("candidate");
    } finally {
      rmSync(t.dir, { recursive: true, force: true });
    }
  });
});
