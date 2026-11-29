import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  canonicalPlaybookEvidence,
  hashPlaybookBullet,
  PLAYBOOK_SIGNATURE_PREFIX,
  type PlaybookEvidenceContent,
  type PlaybookStore,
  type SignedPlaybookEvidence,
} from "../../../dist/memory/playbook.js";
import { ensureHarnessKeypair } from "../../../dist/memory/procedure-harness.js";
import { PROCEDURES_DIR } from "../../../dist/core/config.js";

/**
 * Harness-side Ed25519 authority for scored playbook promotion. It reuses the
 * procedure keypair; the private key never enters the agent process. Mirrors
 * genome-authority.ts and procedure-harness.ts. The agent runtime cannot import
 * this path (trust-anchor import discipline).
 */
export function signPlaybookEvidence(content: PlaybookEvidenceContent, keyDir: string = PROCEDURES_DIR): string {
  const paths = ensureHarnessKeypair(keyDir);
  const privateKey = createPrivateKey(readFileSync(paths.privateKeyPath, "utf8"));
  const signature = sign(null, Buffer.from(canonicalPlaybookEvidence(content), "utf8"), privateKey);
  return `${PLAYBOOK_SIGNATURE_PREFIX}${signature.toString("base64")}`;
}

export interface VerifyAndPromoteBulletInput {
  store: PlaybookStore;
  bulletId: string;
  taskId: string;
  envFingerprint: string;
  checkOutputs: PlaybookEvidenceContent["checkOutputs"];
  /** Number of beacon-firing credited trials, supplied by the harness ledger. */
  creditedBeacons: number;
  minCreditedBeacons?: number;
  keyDir?: string;
  timestamps?: number[];
}

export interface VerifyAndPromoteBulletResult {
  ok: boolean;
  reason?: string;
  signature?: string;
}

/** Harness-side promotion: deterministic gates first, then signed evidence bound
 * to the exact bullet version, content hash and counters that were checked. */
export function verifyAndPromoteBullet(input: VerifyAndPromoteBulletInput): VerifyAndPromoteBulletResult {
  const bullet = input.store.get(input.bulletId);
  if (!bullet) return { ok: false, reason: "playbook bullet not found" };
  if (input.checkOutputs.length === 0 || input.checkOutputs.some((check) => !check.passed)) {
    return { ok: false, reason: "harness checks did not all pass" };
  }
  const minCredited = input.minCreditedBeacons ?? 1;
  if (input.creditedBeacons < minCredited) {
    return { ok: false, reason: `only ${input.creditedBeacons} credited beacon(s); minimum is ${minCredited}` };
  }
  const keyDir = input.keyDir ?? PROCEDURES_DIR;
  const content: PlaybookEvidenceContent = {
    bulletId: bullet.id,
    bulletVersion: bullet.version,
    bulletHash: hashPlaybookBullet(bullet),
    helpful: bullet.helpful,
    harmful: bullet.harmful,
    creditedBeacons: input.creditedBeacons,
    taskId: input.taskId,
    envFingerprint: input.envFingerprint,
    checkOutputs: input.checkOutputs,
    timestamps: input.timestamps ?? [Date.now()],
  };
  const signature = signPlaybookEvidence(content, keyDir);
  const evidence: SignedPlaybookEvidence = { ...content, harnessSignature: signature };
  const promotion = input.store.promoteBullet(bullet.id, evidence);
  return promotion.ok ? { ok: true, signature } : { ok: false, reason: promotion.reason };
}
