/**
 * Sealed-suite access controller and scorer.
 *
 * Protocol (mechanical, not conventional):
 *   1 A human reviews the external suite and sets suite.reviewedBy.
 *   2 `freeze --decisions <file>` requires NTOX_SEAL_TOKEN and pins hashes of
 *      suite.json, verify.mjs and the decisions file. Only one freeze exists.
 *   3 `score --answers <dir>` requires the same token, verifies the pinned hashes
 *      have not changed, scores every task out of process in a fresh temp cwd,
 *      writes the result once, and marks the freeze as scored. A second score is refused.
 *   4 `status` is read-only and logs access.
 *
 * The suite and verifier live outside the workspace by default, so agent tools
 * (readRoots = workspace) cannot reach them without an explicit grant. Set
 * NTOX_SEALED_DIR to relocate the store.
 */
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const STORE = resolve(
  process.env.NTOX_SEALED_DIR ?? "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed",
);
const SUITE = join(STORE, "suite.json");
const VERIFIER = join(STORE, "verify.mjs");
const FREEZE = join(STORE, "freeze.json");
const LOG = join(STORE, "access-log.jsonl");
const SCORED = join(STORE, "scored");

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const hashFile = (path) => sha256(readFileSync(path));
const action = process.argv[2];
const option = (flag) => {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
};

function log(entry) {
  appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n", "utf8");
}

function requireStore() {
  for (const file of [SUITE, VERIFIER]) if (!existsSync(file)) throw new Error(`sealed store missing: ${file}`);
  return { suite: JSON.parse(readFileSync(SUITE, "utf8")), verifierHash: hashFile(VERIFIER), suiteHash: hashFile(SUITE) };
}

function requireFreeze() {
  if (!existsSync(FREEZE)) throw new Error("no freeze: run `freeze --decisions <file>` first");
  return JSON.parse(readFileSync(FREEZE, "utf8"));
}

function requireToken(freeze) {
  const token = process.env.NTOX_SEAL_TOKEN;
  if (!token || sha256(token) !== freeze.tokenHash) throw new Error("seal token missing or incorrect");
}

try {
  if (action === "status") {
    const state = requireFreeze();
    log({ action: "status", freezeId: state.id, scored: state.scored });
    console.log(JSON.stringify({ freezeId: state.id, frozenAt: state.frozenAt, scored: state.scored, decisionsHash: state.decisionsHash, suiteHash: state.suiteHash, verifierHash: state.verifierHash }, null, 2));
  } else if (action === "freeze") {
    const decisions = option("--decisions");
    if (!decisions || !existsSync(decisions)) throw new Error("--decisions <file> is required");
    const token = process.env.NTOX_SEAL_TOKEN;
    if (!token) throw new Error("NTOX_SEAL_TOKEN must be set by the human operator");
    const { suite, suiteHash, verifierHash } = requireStore();
    if (!suite.reviewedBy) throw new Error("suite.reviewedBy is null: a human must review the sealed tasks before freezing");
    if (existsSync(FREEZE)) throw new Error("a freeze already exists; a new run requires a new seal store and a new run ID");
    const freeze = {
      id: `seal-${randomUUID().slice(0, 8)}`,
      frozenAt: new Date().toISOString(),
      decisionsFile: basename(decisions),
      decisionsHash: hashFile(decisions),
      suiteHash,
      verifierHash,
      tokenHash: sha256(token),
      taskIds: suite.tasks.map((task) => task.id),
      scored: false,
    };
    writeFileSync(FREEZE, JSON.stringify(freeze, null, 2), "utf8");
    log({ action: "freeze", freezeId: freeze.id, decisionsHash: freeze.decisionsHash });
    console.log(JSON.stringify(freeze, null, 2));
  } else if (action === "score") {
    const freeze = requireFreeze();
    if (freeze.scored) throw new Error(`freeze ${freeze.id} was already scored; refused`);
    requireToken(freeze);
    const { suite, suiteHash, verifierHash } = requireStore();
    if (suiteHash !== freeze.suiteHash || verifierHash !== freeze.verifierHash) {
      throw new Error("sealed suite or verifier changed after freeze; refused");
    }
    const answersDir = option("--answers");
    if (!answersDir || !existsSync(answersDir)) throw new Error("--answers <dir> is required");

    const work = mkdtempSync(join(tmpdir(), "ntox-seal-score-"));
    const results = [];
    try {
      for (const task of suite.tasks) {
        // Per-task filenames allow one answer directory for the whole suite.
        // Legacy single-task filenames remain accepted for the original protocol.
        const extension = task.kind === "canonical-json" ? "json" : "txt";
        const perTask = join(resolve(answersDir), `${task.id}.${extension}`);
        const legacy = join(resolve(answersDir), extension === "json" ? "answer.json" : "answer.txt");
        const answer = existsSync(perTask) ? perTask : legacy;
        const verdict = spawnSync(process.execPath, [VERIFIER, "--suite", SUITE, "--task", task.id, "--answer", answer], {
          cwd: work,
          encoding: "utf8",
        });
        const result = {
          taskId: task.id,
          kind: task.kind,
          passed: verdict.status === 0,
          infraFailure: verdict.status === 2,
          exitCode: verdict.status,
          stdout: (verdict.stdout ?? "").trim(),
          stderr: (verdict.stderr ?? "").trim().slice(0, 400),
        };
        results.push(result);
        log({ action: "verify", freezeId: freeze.id, taskId: task.id, passed: result.passed, infraFailure: result.infraFailure });
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }

    mkdirSync(SCORED, { recursive: true });
    const report = {
      freezeId: freeze.id,
      runId: option("--run-id") ?? "unspecified",
      scoredAt: new Date().toISOString(),
      decisionsHash: freeze.decisionsHash,
      suiteHash: freeze.suiteHash,
      verifierHash: freeze.verifierHash,
      passed: results.filter((result) => result.passed).length,
      total: results.length,
      results,
    };
    writeFileSync(join(SCORED, `${freeze.id}.json`), JSON.stringify(report, null, 2), "utf8");
    freeze.scored = true;
    freeze.scoredAt = report.scoredAt;
    writeFileSync(FREEZE, JSON.stringify(freeze, null, 2), "utf8");
    log({ action: "score", freezeId: freeze.id, runId: report.runId, passed: report.passed, total: report.total });
    console.log(JSON.stringify(report, null, 2));
  } else {
    throw new Error("usage: score.mjs <status|freeze|score> [--decisions <file>] [--answers <dir>] [--run-id <id>]");
  }
} catch (error) {
  log({ action: action ?? "none", refused: true, reason: error instanceof Error ? error.message : String(error) });
  console.error(`[sealed] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
