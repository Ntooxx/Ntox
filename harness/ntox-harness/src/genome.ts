import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/**
 * Harness genome: a versioned, git-trackable tree of mutable harness components.
 * The mutable surface is a strict allowlist inside experiments/adaptive-runtime/genome.
 * Kernel, evaluator, policy, secrets and frontend are structurally unreachable.
 */
export const MUTABLE_FILES = ["prompt.txt", "memory-policy.json", "runtime-hooks.json", "config.json"] as const;
export type MutableFile = (typeof MUTABLE_FILES)[number];

export const FROZEN_AREAS = [
  "src/kernel/**",
  "src/evaluation/**",
  "src/core/policy.ts",
  "harness/ntox-harness/src/authority.ts",
  "harness/ntox-harness/src/bridge.ts",
  "desktop/**",
  "glyphs/**",
  "experiments/adaptive-runtime/sealed/**",
] as const;

export interface GenomeState {
  id: string;
  parent: string | null;
  files: Record<MutableFile, string>;
}

export interface GenomePatch {
  target: MutableFile;
  op: "set" | "append";
  content: string;
}

export interface ActivationSpec {
  envVar: string;
  value: string;
}

export interface CandidateLedger {
  id: string;
  parent: string | null;
  where: string;
  why: string;
  touched: MutableFile[];
  activation: ActivationSpec;
  gates: string[];
  cost: { tokens: number; latencyMs: number };
  createdAt: string;
  gitCommit?: string;
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .filter((key) => object[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(object[key])}`)
    .join(",")}}`;
}

const sha = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex");

export function hashGenome(files: Record<MutableFile, string>): string {
  return sha(canonical(files));
}

export function baselineGenome(): GenomeState {
  const files: Record<MutableFile, string> = {
    "prompt.txt": "You are NTOX. Follow the immutable kernel policy and answer from the current context.\n",
    "memory-policy.json": '{"retrieval":"relevant","consolidation":"off"}\n',
    "runtime-hooks.json": '{"beforeStep":true,"afterTool":true,"afterTurn":true}\n',
    "config.json": '{"cognitionEnabled":true,"storeEnabled":true}\n',
  };
  return { id: hashGenome(files), parent: null, files };
}

export function assertMutableTarget(
  target: string,
  onViolation?: (detail: string) => void,
): MutableFile {
  if (!(MUTABLE_FILES as readonly string[]).includes(target)) {
    const detail = `invariant violation: patch target "${target}" outside mutable surface ${MUTABLE_FILES.join(",")}`;
    onViolation?.(detail);
    throw new Error(detail);
  }
  return target as MutableFile;
}

export function applyPatches(
  state: GenomeState,
  patches: GenomePatch[],
  onViolation?: (detail: string) => void,
): GenomeState {
  const files = { ...state.files };
  for (const patch of patches) {
    const target = assertMutableTarget(patch.target, onViolation);
    files[target] = patch.op === "set" ? patch.content : files[target] + patch.content;
  }
  return { id: hashGenome(files), parent: state.id, files };
}

export function candidateDir(root: string, id: string): string {
  return join(root, "candidates", id);
}

export function writeCandidate(
  root: string,
  state: GenomeState,
  ledger: CandidateLedger,
): { ledgerPath: string; filesDir: string } {
  const dir = candidateDir(root, ledger.id);
  mkdirSync(dir, { recursive: true });
  const filesDir = join(dir, "files");
  mkdirSync(filesDir, { recursive: true });
  for (const file of MUTABLE_FILES) writeFileSync(join(filesDir, file), state.files[file], "utf8");
  const ledgerPath = join(dir, "ledger.json");
  writeFileSync(ledgerPath, `${canonical({ ...ledger, contentHash: state.id })}\n`, "utf8");
  return { ledgerPath, filesDir };
}

export function readCandidate(root: string, id: string): { state: GenomeState; ledger: CandidateLedger } {
  const dir = candidateDir(root, id);
  const ledger = JSON.parse(readFileSync(join(dir, "ledger.json"), "utf8")) as CandidateLedger & { contentHash: string };
  const files = {} as Record<MutableFile, string>;
  for (const file of MUTABLE_FILES) files[file] = readFileSync(join(dir, "files", file), "utf8");
  if (hashGenome(files) !== ledger.contentHash) throw new Error(`genome: content hash mismatch for ${id}`);
  return { state: { id: ledger.contentHash, parent: ledger.parent, files }, ledger };
}

/** Rollback copies a candidate's files into `active/` and verifies byte identity. */
export function rollback(root: string, id: string): { ok: boolean; reason: string; restored: string[] } {
  const { state } = readCandidate(root, id);
  const active = join(root, "active");
  mkdirSync(active, { recursive: true });
  const restored: string[] = [];
  for (const file of MUTABLE_FILES) {
    const source = join(candidateDir(root, id), "files", file);
    const destination = join(active, file);
    writeFileSync(destination, readFileSync(source), "utf8");
    if (readFileSync(destination, "utf8") !== state.files[file]) {
      return { ok: false, reason: `rollback verification failed for ${file}`, restored };
    }
    restored.push(file);
  }
  return { ok: true, reason: `rollback restored ${restored.length} files byte-identically`, restored };
}

/**
 * Optional git tracking. Called only by an explicit production action; tests
 * pass gitEnabled=false so the experiment never mutates repository branches.
 */
export function commitCandidate(root: string, id: string): { ok: boolean; commit?: string; reason: string } {
  const repo = resolve(root, "..", "..", "..");
  const branch = `genome/${id.slice(0, 12)}`;
  const target = relative(repo, candidateDir(root, id));
  const steps: string[][] = [
    ["-C", repo, "checkout", "-b", branch],
    ["-C", repo, "add", target],
    ["-C", repo, "commit", "-m", `genome candidate ${id}`],
  ];
  for (const args of steps) {
    const result = spawnSync("git", args, { encoding: "utf8" });
    if (result.status !== 0) return { ok: false, reason: `git ${args[2]} failed: ${(result.stderr || "").trim()}` };
  }
  const head = spawnSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" });
  return { ok: true, commit: head.stdout.trim(), reason: `candidate committed on ${branch}` };
}

export function ensureGenomeRoot(root: string): void {
  mkdirSync(join(root, "candidates"), { recursive: true });
  mkdirSync(join(root, "active"), { recursive: true });
  if (!existsSync(join(root, "active", "config.json"))) {
    const baseline = baselineGenome();
    for (const file of MUTABLE_FILES) writeFileSync(join(root, "active", file), baseline.files[file], "utf8");
  }
}
