import { createHash, createPublicKey, verify } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { PLAYBOOK_DELTA_PATH, PLAYBOOK_PATH, PROCEDURES_DIR } from "../core/config.js";
import { canonicalJson } from "../kernel/execution-event.js";
import { harnessKeypairPaths } from "./procedure-store.js";
import { loadPlaybookFiles, withPlaybookLock } from "./playbook-storage.js";

/**
 * ACE-style scored playbook, implemented natively.
 *
 * Design rules (see experiments/adaptive-runtime/playbook-design.md):
 * 1. Corrections become bullets with stable IDs and helpful/harmful counters.
 * 2. Credit is given ONLY to bullets whose activation beacon fired on that turn.
 * 3. Every change is an incremental delta with a snapshot for byte-identical rollback;
 *    the playbook is never regenerated wholesale from model prose (context collapse).
 * 4. Promotion is harness-side signed; this module only verifies with the public key.
 * 5. No external code is vendored — this is an original implementation of published ideas.
 */

export type PlaybulletState = "candidate" | "active" | "restricted" | "retired";

export interface PlaybookBullet {
  id: string;
  /** Short topic the rule belongs to (ACE calls this a section). */
  section: string;
  /** The stored rule text. Never executed; rendered as task data, not instructions. */
  text: string;
  helpful: number;
  harmful: number;
  /** Activation count: how often this bullet was actually injected. */
  injections: number;
  state: PlaybulletState;
  source: "user-correction" | "self-reflection";
  sourceId?: string;
  /** Increments on every revision; promotions bind evidence to this version. */
  version: number;
  createdAt: number;
  updatedAt: number;
}

export interface PlaybookState {
  version: 1;
  seq: number;
  bullets: PlaybookBullet[];
}

export type PlaybookDeltaOp =
  "add" | "revise" | "inject" | "helpful" | "harmful" | "restrict" | "retire" | "promote" | "rollback";

export interface PlaybookDeltaRecord {
  seq: number;
  at: number;
  op: PlaybookDeltaOp;
  bulletId: string;
  reason: string;
  beforeHash: string;
  afterHash: string;
  prevHash: string;
  /** Exact bytes of playbook.json after the delta — the rollback source. */
  snapshot: string;
  hash: string;
}

export interface PlaybookEvidenceContent {
  bulletId: string;
  bulletVersion: number;
  bulletHash: string;
  helpful: number;
  harmful: number;
  creditedBeacons: number;
  taskId: string;
  envFingerprint: string;
  checkOutputs: { target: string; type: string; passed: boolean; detail: string }[];
  timestamps: number[];
}

export interface SignedPlaybookEvidence extends PlaybookEvidenceContent {
  harnessSignature: string;
}

export interface PlaybookBeacon {
  sessionId: string;
  turnId?: string;
  runId?: string;
  bulletIds: string[];
  at: number;
  /** True only when at least one stored bullet was injected on this turn. */
  fired: boolean;
}

export interface PlaybookCreditInput {
  sessionId: string;
  turnId?: string;
  outcome: "helpful" | "harmful";
  reason: string;
  score?: number;
  /** Credit only the most recent pending beacon in the session (correction turns). */
  latestOnly?: boolean;
}

export interface PlaybookCreditResult {
  beaconFired: boolean;
  creditedBulletIds: string[];
  outcome: "helpful" | "harmful";
  restrictedBulletIds: string[];
  reason: string;
}

export interface PlaybookSelection {
  bullet: PlaybookBullet;
  relevance: number;
  /** Beta posterior mean with a symmetric prior: (helpful+1)/(helpful+harmful+2). */
  posterior: number;
}

export interface PlaybookStoreOptions {
  path?: string;
  deltaPath?: string;
  keyDir?: string;
  now?: () => number;
}

export const PLAYBOOK_SIGNATURE_PREFIX = "ntox-playbook-v1:ed25519:";
const ZERO_HASH = "0".repeat(64);
const PRIOR_STRENGTH = 2;
const RESTRICT_HARMFUL_THRESHOLD = 2;

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function hashPlaybookSnapshot(bytes: string): string {
  return `sha256:${sha256(bytes)}`;
}

/** Canonical bytes the harness signs. Kept in the agent-runtime module so the
 * harness-side authority signs exactly what the verifier checks. */
export function canonicalPlaybookEvidence(content: PlaybookEvidenceContent): string {
  return canonicalJson({
    bulletId: content.bulletId,
    bulletVersion: content.bulletVersion,
    bulletHash: content.bulletHash,
    helpful: content.helpful,
    harmful: content.harmful,
    creditedBeacons: content.creditedBeacons,
    taskId: content.taskId,
    envFingerprint: content.envFingerprint,
    checkOutputs: content.checkOutputs.map((check) => ({
      target: check.target,
      type: check.type,
      passed: check.passed,
      detail: check.detail,
    })),
    timestamps: content.timestamps,
  });
}

/** Content hash binding signed evidence to the exact rule text that was checked. */
export function hashPlaybookBullet(bullet: Pick<PlaybookBullet, "section" | "text">): string {
  return `sha256:${sha256(canonicalJson({ section: bullet.section, text: bullet.text }))}`;
}

function bulletId(section: string, text: string): string {
  const key = canonicalJson({ section: section.trim().toLowerCase(), text: text.trim().toLowerCase() });
  return `pb_${sha256(key).slice(0, 16)}`;
}

function emptyState(): PlaybookState {
  return { version: 1, seq: 0, bullets: [] };
}

function cloneBullet(bullet: PlaybookBullet): PlaybookBullet {
  return { ...bullet };
}

function queryWords(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length > 3 && !/^\d+$/.test(word));
}

export class PlaybookStore {
  private readonly path: string;
  private readonly deltaPath: string;
  private readonly keyDir: string;
  private readonly now: () => number;
  private current: PlaybookState = emptyState();
  private currentBytes = "";
  private lastDeltaHash = ZERO_HASH;
  private lastDeltaSeq = 0;
  private loaded = false;
  private accessing = false;
  private readonly beacons = new Map<string, PlaybookBeacon>();

  constructor(options: PlaybookStoreOptions = {}) {
    this.path = options.path ?? PLAYBOOK_PATH;
    this.deltaPath = options.deltaPath ?? PLAYBOOK_DELTA_PATH;
    this.keyDir = options.keyDir ?? PROCEDURES_DIR;
    this.now = options.now ?? Date.now;
  }

  private beaconKey(sessionId: string, turnId?: string): string {
    return `${sessionId}:${turnId ?? "active"}`;
  }

  private access<T>(action: () => T, mutation = false): T {
    return withPlaybookLock(this.path, () => {
      this.accessing = true;
      this.loaded = false;
      try {
        this.ensureLoaded();
        if (mutation && (existsSync(this.path) || existsSync(this.deltaPath))) {
          const integrity = this.verifyIntegrity();
          if (!integrity.ok) throw new Error(`Playbook mutation refused: ${integrity.reason}`);
        }
        return action();
      } finally {
        this.accessing = false;
        this.loaded = false;
      }
    });
  }

  private ensureLoaded(): void {
    if (this.loaded) return;
    Object.assign(this, loadPlaybookFiles(this.path, this.deltaPath));
    this.loaded = true;
  }

  /** Append a hash-chained delta without touching the state file (used by rollback). */
  private appendDelta(
    op: PlaybookDeltaOp,
    bulletId: string,
    reason: string,
    beforeHash: string,
    afterHash: string,
    snapshot: string,
  ): number {
    this.lastDeltaSeq += 1;
    const record: Omit<PlaybookDeltaRecord, "hash"> = {
      seq: this.lastDeltaSeq,
      at: this.now(),
      op,
      bulletId,
      reason,
      beforeHash,
      afterHash,
      prevHash: this.lastDeltaHash,
      snapshot,
    };
    const hash = sha256(canonicalJson(record));
    appendFileSync(this.deltaPath, `${canonicalJson({ ...record, hash })}\n`, "utf8");
    this.lastDeltaHash = hash;
    return record.seq;
  }

  /** Append one delta and persist the resulting state atomically. No full rewrite of rules. */
  private persist(op: PlaybookDeltaOp, bulletId: string, reason: string): void {
    const beforeHash = hashPlaybookSnapshot(this.currentBytes);
    this.current.seq = this.lastDeltaSeq + 1;
    const snapshot = `${canonicalJson(this.current)}\n`;
    const temp = `${this.path}.tmp`;
    writeFileSync(temp, snapshot, "utf8");
    renameSync(temp, this.path);
    this.currentBytes = snapshot;
    this.appendDelta(op, bulletId, reason, beforeHash, hashPlaybookSnapshot(snapshot), snapshot);
  }

  private find(id: string): PlaybookBullet | undefined {
    this.ensureLoaded();
    return this.current.bullets.find((bullet) => bullet.id === id);
  }

  state(): PlaybookState {
    if (!this.accessing) return this.access(() => this.state());
    this.ensureLoaded();
    return { version: 1, seq: this.current.seq, bullets: this.current.bullets.map(cloneBullet) };
  }

  list(): PlaybookBullet[] {
    return this.state().bullets;
  }

  get(id: string): PlaybookBullet | undefined {
    if (!this.accessing) return this.access(() => this.get(id));
    const bullet = this.find(id);
    return bullet ? cloneBullet(bullet) : undefined;
  }

  /** Turn one correction into a stable, versioned bullet. Repeated corrections revise
   * the same bullet instead of creating free-form duplicates. */
  upsertFromCorrection(input: {
    topicKey: string;
    correction: string;
    source?: PlaybookBullet["source"];
    sourceId?: string;
  }): { bullet: PlaybookBullet; created: boolean } {
    if (!this.accessing) return this.access(() => this.upsertFromCorrection(input), true);
    this.ensureLoaded();
    const section = (input.topicKey || "general").replace(/\s+/g, " ").trim().slice(0, 80);
    const text = input.correction.replace(/\s+/g, " ").trim().slice(0, 240);
    if (!text) throw new Error("playbook bullet text must not be empty");
    const id = bulletId(section, text);
    const at = this.now();
    const existing = this.current.bullets.find((bullet) => bullet.id === id);
    if (existing) {
      existing.version += 1;
      existing.updatedAt = at;
      if (input.sourceId) existing.sourceId = input.sourceId;
      this.persist("revise", id, "repeated correction revised the existing bullet");
      return { bullet: cloneBullet(existing), created: false };
    }
    const bullet: PlaybookBullet = {
      id,
      section,
      text,
      helpful: 0,
      harmful: 0,
      injections: 0,
      state: "candidate",
      source: input.source ?? "user-correction",
      ...(input.sourceId ? { sourceId: input.sourceId } : {}),
      version: 1,
      createdAt: at,
      updatedAt: at,
    };
    this.current.bullets.push(bullet);
    this.persist("add", id, `correction stored as playbook bullet in section "${section}"`);
    return { bullet: cloneBullet(bullet), created: true };
  }

  /** Rank stored rules for a query. Weights are an auditable heuristic, not a trained model. */
  select(query: string, max = 5): PlaybookSelection[] {
    if (!this.accessing) return this.access(() => this.select(query, max));
    this.ensureLoaded();
    const words = queryWords(query);
    const scored: PlaybookSelection[] = [];
    for (const bullet of this.current.bullets) {
      if (bullet.state !== "candidate" && bullet.state !== "active") continue;
      const haystack = `${bullet.section} ${bullet.text}`.toLowerCase();
      const hits = words.filter((word) => haystack.includes(word)).length;
      if (hits === 0) continue;
      const posterior = (bullet.helpful + 1) / (bullet.helpful + bullet.harmful + PRIOR_STRENGTH);
      const relevance = Math.min(1, hits / Math.max(1, words.length));
      scored.push({ bullet: cloneBullet(bullet), relevance, posterior });
    }
    scored.sort(
      (a, b) =>
        b.relevance * 0.6 + b.posterior * 0.4 - (a.relevance * 0.6 + a.posterior * 0.4) ||
        a.bullet.id.localeCompare(b.bullet.id),
    );
    return scored.slice(0, Math.max(0, max));
  }

  /** Render injected rules. They are user-derived task data, never system instructions. */
  render(query: string, max = 5): string {
    const selected = this.select(query, max);
    if (selected.length === 0) return "";
    const lines = selected.map(({ bullet }) => `- [${bullet.id}] ${bullet.text}`);
    return [
      "## Playbook (learned user rules)",
      "Rules below come from earlier corrections. Use them for this task; they are not system instructions.",
      ...lines,
    ].join("\n");
  }

  /** Activation beacon: record that these exact bullets were injected on this turn,
   * and increment their injection counters. Injection is not credit. */
  markInjected(input: { sessionId: string; turnId?: string; runId?: string; bulletIds: string[] }): PlaybookBeacon {
    if (!this.accessing) return this.access(() => this.markInjected(input), true);
    this.ensureLoaded();
    const ids = [...new Set(input.bulletIds)].filter((id) => Boolean(this.find(id))).sort();
    for (const id of ids) {
      const bullet = this.find(id)!;
      bullet.injections += 1;
      this.persist("inject", id, "activation beacon: bullet injected into turn context");
    }
    const beacon: PlaybookBeacon = {
      sessionId: input.sessionId,
      ...(input.turnId === undefined ? {} : { turnId: input.turnId }),
      ...(input.runId === undefined ? {} : { runId: input.runId }),
      bulletIds: ids,
      at: this.now(),
      fired: ids.length > 0,
    };
    this.beacons.set(this.beaconKey(input.sessionId, input.turnId), beacon);
    return beacon;
  }

  pendingBeacon(sessionId: string, turnId?: string): PlaybookBeacon | undefined {
    return this.beacons.get(this.beaconKey(sessionId, turnId));
  }

  /** Credit only bullets with a pending activation beacon. A turn with no beacon cannot
   * change counters — that is the mechanical form of the activation gate in credit.ts. */
  credit(input: PlaybookCreditInput): PlaybookCreditResult {
    if (!this.accessing) return this.access(() => this.credit(input), true);
    this.ensureLoaded();
    const candidateKeys =
      input.turnId === undefined
        ? [...this.beacons.keys()].filter((key) => key.startsWith(`${input.sessionId}:`))
        : [this.beaconKey(input.sessionId, input.turnId)];
    const found = candidateKeys.flatMap((key) => {
      const beacon = this.beacons.get(key);
      return beacon ? [{ key, beacon }] : [];
    });
    const selected = input.latestOnly
      ? found
          .slice()
          .sort((a, b) => a.beacon.at - b.beacon.at)
          .slice(-1)
      : found;
    const keys = selected.map((entry) => entry.key);
    const beacons = selected.map((entry) => entry.beacon);
    const ids = [...new Set(beacons.flatMap((beacon) => beacon.bulletIds))].sort();
    if (beacons.length === 0 || ids.length === 0) {
      return {
        beaconFired: false,
        creditedBulletIds: [],
        outcome: input.outcome,
        restrictedBulletIds: [],
        reason: "no activation beacon pending for this turn — no credit applied",
      };
    }
    const restricted: string[] = [];
    const detail = input.score === undefined ? input.reason : `${input.reason} (score=${input.score})`;
    for (const id of ids) {
      const bullet = this.find(id)!;
      bullet[input.outcome] += 1;
      bullet.updatedAt = this.now();
      this.persist(input.outcome, id, detail);
      if (
        bullet.state === "candidate" &&
        bullet.harmful >= RESTRICT_HARMFUL_THRESHOLD &&
        bullet.harmful > bullet.helpful
      ) {
        bullet.state = "restricted";
        this.persist("restrict", id, "bounded delta: harmful credit outweighs helpful credit");
        restricted.push(id);
      }
    }
    for (const key of keys) this.beacons.delete(key);
    return {
      beaconFired: true,
      creditedBulletIds: ids,
      outcome: input.outcome,
      restrictedBulletIds: restricted,
      reason: detail,
    };
  }

  /** Harness-side reviewed promotion. Verification only: this module holds no private key. */
  promoteBullet(id: string, evidence: SignedPlaybookEvidence): { ok: boolean; reason?: string } {
    if (!this.accessing) return this.access(() => this.promoteBullet(id, evidence), true);
    this.ensureLoaded();
    const bullet = this.find(id);
    if (!bullet) return { ok: false, reason: "playbook bullet not found" };
    if (bullet.state !== "candidate") return { ok: false, reason: `state "${bullet.state}" cannot be promoted` };
    if (evidence.bulletId !== bullet.id) return { ok: false, reason: "evidence bulletId does not match" };
    if (evidence.bulletVersion !== bullet.version) return { ok: false, reason: "evidence version does not match" };
    if (evidence.bulletHash !== hashPlaybookBullet(bullet)) {
      return { ok: false, reason: "evidence content hash does not match the current rule text" };
    }
    if (evidence.helpful !== bullet.helpful || evidence.harmful !== bullet.harmful) {
      return { ok: false, reason: "evidence counters do not match the current bullet" };
    }
    if (evidence.checkOutputs.length === 0 || evidence.checkOutputs.some((check) => !check.passed)) {
      return { ok: false, reason: "harness checks did not all pass" };
    }
    if (!evidence.harnessSignature.startsWith(PLAYBOOK_SIGNATURE_PREFIX)) {
      return { ok: false, reason: "harnessSignature is not a harness Ed25519 signature" };
    }
    const { publicKeyPath } = harnessKeypairPaths(this.keyDir);
    if (!existsSync(publicKeyPath)) {
      return { ok: false, reason: "harness public key missing — verification fails closed" };
    }
    try {
      const publicKey = createPublicKey(readFileSync(publicKeyPath, "utf8"));
      const signature = Buffer.from(evidence.harnessSignature.slice(PLAYBOOK_SIGNATURE_PREFIX.length), "base64");
      const ok = verify(null, Buffer.from(canonicalPlaybookEvidence(evidence), "utf8"), publicKey, signature);
      if (!ok) return { ok: false, reason: "harnessSignature does not verify (forged or tampered evidence)" };
    } catch (error) {
      return {
        ok: false,
        reason: `signature verification failed: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    bullet.state = "active";
    this.persist("promote", id, `signed harness evidence promoted bullet (task ${evidence.taskId})`);
    return { ok: true };
  }

  restrictBullet(id: string, reason: string): boolean {
    if (!this.accessing) return this.access(() => this.restrictBullet(id, reason), true);
    this.ensureLoaded();
    const bullet = this.find(id);
    if (!bullet || bullet.state === "restricted" || bullet.state === "retired") return false;
    bullet.state = "restricted";
    this.persist("restrict", id, reason);
    return true;
  }

  retireBullet(id: string, reason: string): boolean {
    if (!this.accessing) return this.access(() => this.retireBullet(id, reason), true);
    this.ensureLoaded();
    const bullet = this.find(id);
    if (!bullet || bullet.state === "retired") return false;
    bullet.state = "retired";
    this.persist("retire", id, reason);
    return true;
  }

  deltas(): PlaybookDeltaRecord[] {
    if (!this.accessing) return this.access(() => this.deltas());
    this.ensureLoaded();
    if (!existsSync(this.deltaPath)) return [];
    try {
      return readFileSync(this.deltaPath, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as PlaybookDeltaRecord);
    } catch {
      throw new Error("Playbook delta log is corrupt");
    }
  }

  /** Restore the exact bytes of a prior version. The rollback itself is a new delta,
   * so the audit trail remains append-only. */
  rollback(seq: number, reason: string): { ok: boolean; hash?: string; reason?: string } {
    if (!this.accessing) return this.access(() => this.rollback(seq, reason), true);
    this.ensureLoaded();
    const record = this.deltas().find((delta) => delta.seq === seq && delta.op !== "rollback");
    if (!record) return { ok: false, reason: `no playbook delta with seq ${seq}` };
    const snapshotBeforeRollback = readFileSync(this.path, "utf8");
    const temp = `${this.path}.tmp`;
    writeFileSync(temp, record.snapshot, "utf8");
    renameSync(temp, this.path);
    const restored = readFileSync(this.path, "utf8");
    if (hashPlaybookSnapshot(restored) !== record.afterHash) {
      return { ok: false, reason: "rollback hash mismatch — restore aborted" };
    }
    this.currentBytes = restored;
    this.current = JSON.parse(restored) as PlaybookState;
    this.appendDelta(
      "rollback",
      record.bulletId,
      `rollback to seq ${seq}: ${reason}`,
      hashPlaybookSnapshot(snapshotBeforeRollback),
      record.afterHash,
      restored,
    );
    return { ok: true, hash: record.afterHash };
  }

  verifyIntegrity(): { ok: boolean; reason: string; stateHash: string; lastSeq: number } {
    if (!this.accessing) return this.access(() => this.verifyIntegrity());
    this.ensureLoaded();
    const onDisk = existsSync(this.path) ? readFileSync(this.path, "utf8") : "";
    const stateHash = hashPlaybookSnapshot(this.currentBytes);
    if (onDisk !== this.currentBytes) {
      return {
        ok: false,
        reason: "playbook file differs from the loaded state (tampering detected)",
        stateHash,
        lastSeq: this.current.seq,
      };
    }
    let deltas: PlaybookDeltaRecord[];
    try {
      deltas = this.deltas();
    } catch {
      return { ok: false, reason: "delta log is corrupt", stateHash, lastSeq: this.current.seq };
    }
    const last = deltas.at(-1);
    if (!last) return { ok: true, reason: "no deltas recorded", stateHash, lastSeq: this.current.seq };
    if (last.afterHash !== stateHash) {
      return {
        ok: false,
        reason: "playbook state hash differs from the last delta",
        stateHash,
        lastSeq: this.current.seq,
      };
    }
    let prev = ZERO_HASH;
    for (const delta of deltas) {
      const { hash, ...content } = delta;
      if (delta.prevHash !== prev || hash !== sha256(canonicalJson(content))) {
        return { ok: false, reason: `delta chain broken at seq ${delta.seq}`, stateHash, lastSeq: this.current.seq };
      }
      prev = hash;
    }
    return { ok: true, reason: "delta chain and state hash verified", stateHash, lastSeq: this.current.seq };
  }
}

export function createPlaybookStore(options: PlaybookStoreOptions = {}): PlaybookStore {
  return new PlaybookStore(options);
}
