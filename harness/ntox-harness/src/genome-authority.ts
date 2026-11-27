import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { canonicalJson } from "../../../dist/kernel/execution-event.js";
import { ensureHarnessKeypair } from "../../../dist/memory/procedure-harness.js";

/**
 * Harness-side Ed25519 authority for genome promotion. It reuses the exact
 * keypair created for procedure promotion; the private key never leaves this
 * process. The agent runtime cannot import this path (import-discipline test).
 */
const SIGNATURE_PREFIX = "ntox-genome-v1:ed25519:";

export interface GenomeEvidence {
  candidateId: string;
  parent: string | null;
  contentHash: string;
  verdictRunId: string;
  pairedZ: number | null;
  failureTaskGain: number | null;
  retainedTaskDrift: number | null;
  admissionMargin: number | null;
  sealedFreezeId: string;
  gateResults: { validity: boolean; activation: boolean; significance: boolean };
}

export function evidenceHash(evidence: GenomeEvidence): string {
  return createHash("sha256").update(canonicalJson(evidence), "utf8").digest("hex");
}

export function signGenomeEvidence(evidence: GenomeEvidence, keyDir?: string): string {
  const paths = ensureHarnessKeypair(keyDir);
  const privateKey = createPrivateKey(readFileSync(paths.privateKeyPath, "utf8"));
  const signature = sign(null, Buffer.from(canonicalJson(evidence), "utf8"), privateKey);
  return `${SIGNATURE_PREFIX}${signature.toString("base64")}`;
}

export function verifyGenomeEvidence(evidence: GenomeEvidence, signature: string, keyDir?: string): boolean {
  if (!signature.startsWith(SIGNATURE_PREFIX)) return false;
  const paths = ensureHarnessKeypair(keyDir);
  const publicKey = createPublicKey(readFileSync(paths.publicKeyPath, "utf8"));
  try {
    return verify(
      null,
      Buffer.from(canonicalJson(evidence), "utf8"),
      publicKey,
      Buffer.from(signature.slice(SIGNATURE_PREFIX.length), "base64"),
    );
  } catch {
    return false;
  }
}
