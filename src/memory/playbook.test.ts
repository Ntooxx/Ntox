import { afterEach, describe, expect, it } from "vitest";
import { createPrivateKey, sign } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PlaybookStore,
  PLAYBOOK_SIGNATURE_PREFIX,
  canonicalPlaybookEvidence,
  hashPlaybookBullet,
  type PlaybookEvidenceContent,
  type SignedPlaybookEvidence,
} from "./playbook.js";
import { ensureHarnessKeypair } from "./procedure-harness.js";

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), "ntox-playbook-"));
  const store = new PlaybookStore({
    path: join(dir, "playbook.json"),
    deltaPath: join(dir, "playbook-deltas.jsonl"),
    keyDir: join(dir, "keys"),
  });
  return { store, dir, path: join(dir, "playbook.json"), keyDir: join(dir, "keys") };
}

function signedEvidence(
  store: PlaybookStore,
  keyDir: string,
  overrides: Partial<PlaybookEvidenceContent> = {},
): SignedPlaybookEvidence {
  const bullet = store.list()[0];
  ensureHarnessKeypair(keyDir);
  const content: PlaybookEvidenceContent = {
    bulletId: bullet.id,
    bulletVersion: bullet.version,
    bulletHash: hashPlaybookBullet(bullet),
    helpful: bullet.helpful,
    harmful: bullet.harmful,
    creditedBeacons: 2,
    taskId: "task-1",
    envFingerprint: "env-1",
    checkOutputs: [{ target: "probe", type: "exact", passed: true, detail: "ok" }],
    timestamps: [1700000000000],
    ...overrides,
  };
  const privateKey = createPrivateKey(readFileSync(join(keyDir, ".harness.private.key"), "utf8"));
  const signature = sign(null, Buffer.from(canonicalPlaybookEvidence(content), "utf8"), privateKey).toString("base64");
  return { ...content, harnessSignature: `${PLAYBOOK_SIGNATURE_PREFIX}${signature}` };
}

describe("PlaybookStore — scored bullets and incremental deltas", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it("turns a correction into a stable candidate bullet, revising rather than duplicating", () => {
    const t = tempStore();
    dirs.push(t.dir);
    const first = t.store.upsertFromCorrection({ topicKey: "harbor", correction: "harbor token is navy-ember" });
    expect(first.created).toBe(true);
    expect(first.bullet.state).toBe("candidate");
    expect(first.bullet.helpful).toBe(0);
    expect(first.bullet.id).toMatch(/^pb_[0-9a-f]{16}$/);

    const again = t.store.upsertFromCorrection({ topicKey: "harbor", correction: "harbor token is navy-ember" });
    expect(again.created).toBe(false);
    expect(again.bullet.version).toBe(2);
    expect(t.store.list()).toHaveLength(1);
    expect(t.store.deltas().map((delta) => delta.op)).toEqual(["add", "revise"]);
    // Original text and counters are never rewritten wholesale.
    expect(t.store.list()[0].text).toBe(first.bullet.text);
  });

  it("ranks by relevance and Bayesian helpful/harmful posterior", () => {
    const t = tempStore();
    dirs.push(t.dir);
    t.store.upsertFromCorrection({ topicKey: "redis", correction: "redis cache keys need a namespace prefix" });
    t.store.upsertFromCorrection({ topicKey: "redis", correction: "redis eviction uses allkeys-lru" });
    const [a, b] = t.store.list();
    t.store.markInjected({ sessionId: "s", turnId: "t1", bulletIds: [a.id] });
    t.store.credit({ sessionId: "s", turnId: "t1", outcome: "helpful", reason: "objective pass" });
    t.store.markInjected({ sessionId: "s", turnId: "t2", bulletIds: [b.id] });
    t.store.credit({ sessionId: "s", turnId: "t2", outcome: "harmful", reason: "objective fail" });

    const selected = t.store.select("redis cache namespace", 5);
    expect(selected[0].bullet.id).toBe(a.id);
    expect(selected[0].posterior).toBeGreaterThan(selected[1].posterior);
    expect(t.store.render("redis cache namespace")).toContain(`[${a.id}]`);
    expect(t.store.render("unrelated topic")).toBe("");
  });

  it("credits only bullets whose activation beacon fired", () => {
    const t = tempStore();
    dirs.push(t.dir);
    const a = t.store.upsertFromCorrection({ topicKey: "a", correction: "alpha rule about ordering" }).bullet;
    const b = t.store.upsertFromCorrection({ topicKey: "b", correction: "beta rule about ordering" }).bullet;

    const noBeacon = t.store.credit({ sessionId: "s", turnId: "none", outcome: "harmful", reason: "correction" });
    expect(noBeacon.beaconFired).toBe(false);
    expect(t.store.get(a.id)!.harmful).toBe(0);

    const beacon = t.store.markInjected({ sessionId: "s", turnId: "t1", bulletIds: [a.id] });
    expect(beacon.fired).toBe(true);
    expect(t.store.get(a.id)!.injections).toBe(1);
    expect(t.store.get(b.id)!.injections).toBe(0);
    const credited = t.store.credit({ sessionId: "s", turnId: "t1", outcome: "helpful", reason: "objective pass" });
    expect(credited.creditedBulletIds).toEqual([a.id]);
    expect(t.store.get(a.id)!.helpful).toBe(1);
    expect(t.store.get(b.id)!.helpful).toBe(0);
    expect(t.store.pendingBeacon("s", "t1")).toBeUndefined();
  });

  it("credits only the latest pending beacon when requested", () => {
    const t = tempStore();
    dirs.push(t.dir);
    const a = t.store.upsertFromCorrection({ topicKey: "a", correction: "a rule about ordering" }).bullet;
    const b = t.store.upsertFromCorrection({ topicKey: "b", correction: "b rule about ordering" }).bullet;
    t.store.markInjected({ sessionId: "s", turnId: "older", bulletIds: [a.id] });
    t.store.markInjected({ sessionId: "s", turnId: "newer", bulletIds: [b.id] });
    const result = t.store.credit({
      sessionId: "s",
      outcome: "harmful",
      reason: "correction credits only the most recent injection",
      latestOnly: true,
    });
    expect(result.creditedBulletIds).toEqual([b.id]);
    expect(t.store.get(a.id)!.harmful).toBe(0);
    expect(t.store.get(b.id)!.harmful).toBe(1);
    expect(t.store.pendingBeacon("s", "older")).toBeDefined();
  });

  it("auto-restricts a repeatedly harmful bullet instead of deleting it", () => {
    const t = tempStore();
    dirs.push(t.dir);
    const bullet = t.store.upsertFromCorrection({ topicKey: "x", correction: "x rule about formatting" }).bullet;
    for (const turn of ["t1", "t2"]) {
      t.store.markInjected({ sessionId: "s", turnId: turn, bulletIds: [bullet.id] });
      t.store.credit({ sessionId: "s", turnId: turn, outcome: "harmful", reason: "user correction" });
    }
    expect(t.store.get(bullet.id)!.state).toBe("restricted");
    expect(t.store.get(bullet.id)!.harmful).toBe(2);
    expect(t.store.select("x rule formatting")).toHaveLength(0);
    expect(t.store.deltas().filter((delta) => delta.op === "restrict")).toHaveLength(1);
  });

  it("rolls back to byte-identical state and keeps an append-only audit trail", () => {
    const t = tempStore();
    dirs.push(t.dir);
    const bullet = t.store.upsertFromCorrection({ topicKey: "z", correction: "z rule about ordering" }).bullet;
    const targetSeq = t.store.state().seq;
    const recorded = t.store.deltas().find((delta) => delta.seq === targetSeq)!;
    t.store.markInjected({ sessionId: "s", turnId: "t1", bulletIds: [bullet.id] });
    t.store.credit({ sessionId: "s", turnId: "t1", outcome: "helpful", reason: "pass" });
    expect(t.store.get(bullet.id)!.helpful).toBe(1);

    const result = t.store.rollback(targetSeq, "revert unproven credit");
    expect(result.ok).toBe(true);
    expect(readFileSync(t.path, "utf8")).toBe(recorded.snapshot);
    expect(t.store.get(bullet.id)!.helpful).toBe(0);
    expect(t.store.deltas().at(-1)!.op).toBe("rollback");
    expect(t.store.verifyIntegrity().ok).toBe(true);
  });

  it("detects tampering and a broken delta chain", () => {
    const t = tempStore();
    dirs.push(t.dir);
    const bullet = t.store.upsertFromCorrection({ topicKey: "q", correction: "q rule about ordering" }).bullet;
    t.store.markInjected({ sessionId: "s", turnId: "t1", bulletIds: [bullet.id] });
    expect(t.store.verifyIntegrity().ok).toBe(true);
    writeFileSync(t.path, "{}\n");
    expect(t.store.verifyIntegrity().ok).toBe(false);
  });

  it("promotes only with a verifiable harness signature bound to the exact bullet", () => {
    const t = tempStore();
    dirs.push(t.dir);
    const bullet = t.store.upsertFromCorrection({ topicKey: "p", correction: "p rule about promotion" }).bullet;
    expect(t.store.promoteBullet(bullet.id, signedEvidence(t.store, t.keyDir)).ok).toBe(true);
    expect(t.store.get(bullet.id)!.state).toBe("active");
    expect(t.store.promoteBullet(bullet.id, signedEvidence(t.store, t.keyDir)).ok).toBe(false);

    const other = tempStore();
    dirs.push(other.dir);
    const b2 = other.store.upsertFromCorrection({ topicKey: "p", correction: "p rule about promotion" }).bullet;
    const forged = signedEvidence(other.store, other.keyDir, { bulletId: b2.id });
    const t2 = tempStore();
    dirs.push(t2.dir);
    const b3 = t2.store.upsertFromCorrection({ topicKey: "p", correction: "p rule about promotion" }).bullet;
    ensureHarnessKeypair(t2.keyDir); // verifier has a key, but it is not the signer's key
    expect(b3.id).toBe(b2.id);
    const rejection = t2.store.promoteBullet(b3.id, forged);
    expect(rejection.ok).toBe(false);
    expect(rejection.reason).toContain("does not verify");
    expect(existsSync(join(t2.keyDir, ".harness.public.key"))).toBe(true);
  });

  it("fails closed when the harness public key is missing", () => {
    const t = tempStore();
    dirs.push(t.dir);
    const bullet = t.store.upsertFromCorrection({ topicKey: "m", correction: "m rule about promotion" }).bullet;
    const evidence = signedEvidence(t.store, t.keyDir);
    rmSync(t.keyDir, { recursive: true, force: true });
    const result = t.store.promoteBullet(bullet.id, evidence);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("fails closed");
  });
});
