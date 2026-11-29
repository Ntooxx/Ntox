import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, unlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { canonicalJson } from "../kernel/execution-event.js";
import type { PlaybookDeltaRecord, PlaybookState } from "./playbook.js";

export function loadPlaybookFiles(path: string, deltaPath: string) {
  mkdirSync(dirname(deltaPath), { recursive: true });
  let current: PlaybookState = { version: 1, seq: 0, bullets: [] };
  let currentBytes = `${canonicalJson(current)}\n`;
  if (existsSync(path)) {
    try {
      const bytes = readFileSync(path, "utf8");
      const parsed = JSON.parse(bytes) as PlaybookState;
      if (parsed.version !== 1 || !Array.isArray(parsed.bullets)) throw new Error("unsupported playbook state");
      current = parsed;
      currentBytes = bytes;
    } catch {
      // Empty retrieval; the integrity gate refuses mutations of a corrupt store.
    }
  }
  let lastDeltaHash = "0".repeat(64);
  let lastDeltaSeq = 0;
  if (existsSync(deltaPath)) {
    try {
      const last = readFileSync(deltaPath, "utf8").split("\n").filter(Boolean).at(-1);
      if (last) {
        const record = JSON.parse(last) as PlaybookDeltaRecord;
        lastDeltaHash = record.hash;
        lastDeltaSeq = record.seq;
      }
    } catch {
      // Full verification rejects a corrupt log before any write.
    }
  }
  return { current, currentBytes, lastDeltaHash, lastDeltaSeq };
}

/** Serialize readers and writers across instances and processes. A crashed owner's
 * lock is deliberately not stolen: recovery requires verifying the store first. */
export function withPlaybookLock<T>(path: string, action: () => T): T {
  mkdirSync(dirname(path), { recursive: true });
  const canonical = join(realpathSync(dirname(resolve(path))), basename(path));
  const lock = `${canonical}.lock`;
  const deadline = Date.now() + 2_000;
  const wait = new Int32Array(new SharedArrayBuffer(4));
  let fd: number;
  for (;;) {
    try {
      fd = openSync(lock, "wx", 0o600);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (Date.now() >= deadline)
        throw new Error(`Playbook is locked: ${lock}. Retry after the writer finishes.`, { cause: error });
      Atomics.wait(wait, 0, 0, 10);
    }
  }
  try {
    return action();
  } finally {
    closeSync(fd);
    unlinkSync(lock);
  }
}
