/**
 * Paired sealed baseline (pre-registered in preregistration-v5-paired-sealed.md).
 *
 * score.mjs allows one score per freeze, so each (model x arm) cell gets a
 * distinct fresh store and freeze. All freezes are written before any model
 * call; each is scored exactly once afterwards. Pairing is by sealed task ID.
 */
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-paired-sealed-"));
process.env.NTOX_DIR = join(TEMP, "ntox"); // isolate stores before module import

const { createCognitiveLayer } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/cognition/index.js`);
const { bootstrapCI, mean, pairedDifferences, stddev } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`);

const RUN_ID = `paired-sealed-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, "seal-access"), { recursive: true });
const COST_LOG = join(OUT, "cost-ledger.jsonl");
const COMMIT = "46d423fd1218c7df288f6c51be2c4ef6491708bb";
const DECISIONS = join(REPO, "experiments", "adaptive-runtime", "preregistration-v5-paired-sealed.md");
const SCORER = join(REPO, "experiments", "adaptive-runtime", "sealed", "score.mjs");
const SOURCE_STORE = resolve(process.env.NTOX_SOURCE_SEALED_DIR ?? "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed");
const MODELS = (process.env.NTOX_PAIRED_MODELS ?? "inclusionai/lingsante-3.1-air-vl,deepseek/deepseek-chat")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const ARMS = ["kernel-only", "cognitive"];

let runningCost = 0;
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const hashFile = (path) => sha256(readFileSync(path));

function record(event, extra = {}) {
  const entry = { at: new Date().toISOString(), runId: RUN_ID, event, callCostUsd: 0, runningCostUsd: Number(runningCost.toFixed(8)), ...extra };
  appendFileSync(COST_LOG, `${JSON.stringify(entry)}\n`, "utf8");
  console.log(JSON.stringify(entry));
}

const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing; cannot run treatment");

const token = `seal-${randomUUID()}`;

const decisionsHash = hashFile(DECISIONS);
record("start", { commit: COMMIT, decisionsHash, models: MODELS, arms: ARMS, sourceStore: SOURCE_STORE });

// ---- 1. create four fresh stores and verify byte identity -------------------
const cells = [];
const expectedSuiteHash = hashFile(join(SOURCE_STORE, "suite.json"));
const expectedVerifierHash = hashFile(join(SOURCE_STORE, "verify.mjs"));
const sourceSuite = JSON.parse(readFileSync(join(SOURCE_STORE, "suite.json"), "utf8"));
if (!sourceSuite.reviewedBy) throw new Error("source suite.reviewedBy is null; freeze would be refused");

for (const model of MODELS) {
  for (const arm of ARMS) {
    const store = mkdtempSync(join(tmpdir(), "ntox-paired-seal-"));
    copyFileSync(join(SOURCE_STORE, "suite.json"), join(store, "suite.json"));
    copyFileSync(join(SOURCE_STORE, "verify.mjs"), join(store, "verify.mjs"));
    const suiteHash = hashFile(join(store, "suite.json"));
    const verifierHash = hashFile(join(store, "verify.mjs"));
    if (suiteHash !== expectedSuiteHash || verifierHash !== expectedVerifierHash) {
      throw new Error(`${model}/${arm}: copied suite or verifier hash mismatch`);
    }
    if (existsSync(join(store, "freeze.json"))) throw new Error(`${model}/${arm}: fresh store already frozen`);
    cells.push({ model, arm, store, suiteHash, verifierHash, suite: sourceSuite });
  }
}
record("stores_ready", { cells: cells.length, suiteHash: expectedSuiteHash, verifierHash: expectedVerifierHash });

// ---- 2. freeze ALL cells before any model call ------------------------------
for (const cell of cells) {
  const env = { ...process.env, NTOX_SEALED_DIR: cell.store, NTOX_SEAL_TOKEN: token };
  const freeze = spawnSync(process.execPath, [SCORER, "freeze", "--decisions", DECISIONS], { cwd: REPO, env, encoding: "utf8" });
  if (freeze.status !== 0) throw new Error(`freeze refused for ${cell.model}/${cell.arm}: ${freeze.stderr}`);
  const result = JSON.parse(freeze.stdout);
  if (result.decisionsHash !== decisionsHash) throw new Error(`${cell.model}/${cell.arm}: decisions hash mismatch`);
  if (result.suiteHash !== cell.suiteHash || result.verifierHash !== cell.verifierHash) {
    throw new Error(`${cell.model}/${cell.arm}: freeze pin mismatch`);
  }
  cell.freezeId = result.id;
  cell.frozenAt = result.frozenAt;
  record("freeze", { model: cell.model, arm: cell.arm, freezeId: cell.freezeId, decisionsHash: result.decisionsHash });
}
record("all_frozen_before_calls", { freezeIds: cells.map((cell) => cell.freezeId) });

// ---- 3. build the fixed cognitive prefix, then generate answers -------------
const layer = createCognitiveLayer({
  cognitionEnabled: true,
  theoryEnabled: false,
  memoryEnabled: false,
  mistakesEnabled: false,
  strategyEnabled: true,
  storeEnabled: false,
});
const cognitiveContext = (await layer.beforeStep({
  sessionId: "eval",
  turnId: "context",
  userMessage: "Solve a deterministic transformation task and report only the final answer.",
})).prompt;

function parseAnswer(text) {
  let value = String(text ?? "").trim();
  if (value.startsWith("```")) {
    const lines = value.split("\n");
    lines.shift();
    if (lines.at(-1)?.trim() === "```") lines.pop();
    value = lines.join("\n").trim();
  }
  return value;
}

function normalizeAnswer(task, answer) {
  const value = parseAnswer(answer);
  if (task.kind === "canonical-json") {
    try {
      const parsed = JSON.parse(value);
      const sorted = {};
      for (const key of Object.keys(parsed).sort()) sorted[key] = parsed[key];
      return JSON.stringify(sorted);
    } catch {
      return value;
    }
  }
  return value;
}

function systemPrompt(kind) {
  const format =
    kind === "canonical-json"
      ? "Output compact JSON with no spaces."
      : kind === "topo-order"
        ? "Output one node name per line, nothing else."
        : "Output only the final value.";
  return `You are an evaluation agent. Do not call tools and do not explain. ${format} Reply with exactly the final answer.`;
}

async function callModel(model, arm, task) {
  const user = `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n`;
  const content = arm === "cognitive" ? `${cognitiveContext}\n\n${user}\nFinal answer:` : `${user}\nFinal answer:`;
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt(task.kind) },
        { role: "user", content },
      ],
      temperature: 0.2,
      seed: 101,
      max_tokens: 256,
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(`HTTP ${response.status}: ${body.error?.message?.slice(0, 120) ?? "unknown"}`);
  }
  const body = await response.json();
  const cost = Number(body.usage?.cost ?? 0);
  runningCost += cost;
  record("model_call", {
    model,
    arm,
    taskId: task.id,
    callCostUsd: cost,
    promptTokens: body.usage?.prompt_tokens ?? 0,
    completionTokens: body.usage?.completion_tokens ?? 0,
    totalTokens: body.usage?.total_tokens ?? 0,
  });
  return body.choices?.[0]?.message?.content ?? "";
}

for (const cell of cells) {
  const answerDir = join(TEMP, "answers", `${cell.model.replace(/[^\w-]/g, "_")}__${cell.arm}`);
  mkdirSync(answerDir, { recursive: true });
  cell.answerDir = answerDir;
  cell.calls = [];
  for (const task of cell.suite.tasks) {
    let text;
    let infraFailure = false;
    try {
      text = await callModel(cell.model, cell.arm, task);
    } catch (error) {
      text = "";
      infraFailure = true;
      record("model_call_failed", { model: cell.model, arm: cell.arm, taskId: task.id, reason: String(error).slice(0, 200) });
    }
    const file = join(answerDir, `${task.id}.${task.kind === "canonical-json" ? "json" : "txt"}`);
    writeFileSync(file, `${normalizeAnswer(task, text)}\n`, "utf8");
    cell.calls.push({ taskId: task.id, kind: task.kind, infraFailure });
  }
}

// ---- 4. score each freeze exactly once -------------------------------------
for (const cell of cells) {
  const env = { ...process.env, NTOX_SEALED_DIR: cell.store, NTOX_SEAL_TOKEN: token };
  const score = spawnSync(process.execPath, [SCORER, "score", "--answers", cell.answerDir, "--run-id", `${RUN_ID}::${cell.model}::${cell.arm}`], {
    cwd: REPO,
    env,
    encoding: "utf8",
  });
  if (score.status !== 0) throw new Error(`score refused for ${cell.model}/${cell.arm}: ${score.stderr}`);
  cell.report = JSON.parse(score.stdout);
  copyFileSync(join(cell.store, "access-log.jsonl"), join(OUT, "seal-access", `${cell.model.replace(/[^\w-]/g, "_")}__${cell.arm}.jsonl`));
  record("score", {
    model: cell.model,
    arm: cell.arm,
    freezeId: cell.freezeId,
    passed: cell.report.passed,
    total: cell.report.total,
    infraFailures: cell.calls.filter((call) => call.infraFailure).length,
  });
}

// ---- 5. paired statistics ---------------------------------------------------
const comparisons = [];
for (const model of MODELS) {
  const kernel = cells.find((cell) => cell.model === model && cell.arm === "kernel-only");
  const cognitive = cells.find((cell) => cell.model === model && cell.arm === "cognitive");
  const passByTask = (cell) =>
    new Map(cell.report.results.map((result) => [result.taskId, result.passed ? 1 : 0]));
  const kernelPass = passByTask(kernel);
  const cognitivePass = passByTask(cognitive);
  const ids = [...kernelPass.keys()].filter((id) => cognitivePass.has(id)).sort();
  const diffs = pairedDifferences(
    ids.map((id) => kernelPass.get(id)),
    ids.map((id) => cognitivePass.get(id)),
  );
  const sd = stddev(diffs);
  const z = diffs.length === 0 || sd === 0 ? 0 : mean(diffs) / (sd / Math.sqrt(diffs.length));
  const ci = bootstrapCI(diffs, { seed: 1337, iterations: 2000 });
  comparisons.push({
    model,
    pairedTasks: ids.length,
    kernelPassed: kernel.report.passed,
    cognitivePassed: cognitive.report.passed,
    total: kernel.report.total,
    meanDifference: Number(ci.mean.toFixed(4)),
    pairedZ: Number(z.toFixed(4)),
    ci: { mean: Number(ci.mean.toFixed(4)), lower: Number(ci.lower.toFixed(4)), upper: Number(ci.upper.toFixed(4)), confidence: ci.confidence },
    thresholdCleared: Number(z.toFixed(4)) >= 1.96,
  });
}

const cleared = comparisons.filter((comparison) => comparison.thresholdCleared);
const decision =
  cleared.length === 0
    ? "NULL: no model cleared the pre-registered paired threshold on the sealed suite"
    : cleared.length === 1
      ? "SINGLE-MODEL OBSERVATION: one model cleared the threshold; two-model replication rule not met"
      : "TWO-MODEL OBSERVATION: both cleared; equal-compute sealed control and senior review still required before any claim";

const report = {
  runId: RUN_ID,
  commit: COMMIT,
  decisionsFile: "preregistration-v5-paired-sealed.md",
  decisionsHash,
  tokenHash: sha256(token),
  sourceStore: SOURCE_STORE,
  suiteHash: expectedSuiteHash,
  verifierHash: expectedVerifierHash,
  suiteReviewedBy: sourceSuite.reviewedBy,
  models: MODELS,
  arms: ARMS,
  design: { attemptsPerTask: 1, seed: 101, temperature: 0.2, maxTokens: 256, pairingUnit: "sealed task ID", statistic: "paired z + bootstrap percentile 95% CI (seed 1337, 2000 resamples)" },
  cells: cells.map((cell) => ({
    model: cell.model,
    arm: cell.arm,
    freezeId: cell.freezeId,
    frozenAt: cell.frozenAt,
    scoredAt: cell.report.scoredAt,
    decisionsHash: cell.report.decisionsHash,
    suiteHash: cell.report.suiteHash,
    passed: cell.report.passed,
    total: cell.report.total,
    perTask: cell.report.results.map((result) => ({ taskId: result.taskId, kind: result.kind, passed: result.passed, infraFailure: result.infraFailure })),
    infraFailures: cell.calls.filter((call) => call.infraFailure).length,
  })),
  comparisons,
  costUsd: Number(runningCost.toFixed(8)),
  decision,
  limitations: [
    "Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty",
    "K=1 per task, unlike the K=3 selection design",
    "The cognitive context is one fixed prefix, not per-task adaptive state",
    "Output token totals can differ between arms; latency and memory not analysed",
    "Senior review is agent-performed under explicit operator delegation, not independent human review",
    "No second runtime: no DSH/Kilo CLI binary was available",
  ],
};
writeFileSync(join(OUT, "paired-sealed-report.json"), JSON.stringify(report, null, 2), "utf8");

const safe = (value, digits = 4) => (typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "n/a");
const lines = [];
lines.push(`# Paired sealed baseline — ${RUN_ID}`, "");
lines.push(`**Commit:** ${COMMIT} · **Decisions:** preregistration-v5-paired-sealed.md (\`${decisionsHash}\`)`, "");
lines.push(`**Suite hash:** \`${expectedSuiteHash}\` · **Verifier hash:** \`${expectedVerifierHash}\` · **Reviewed by:** ${sourceSuite.reviewedBy}`, "");
lines.push("## Absolute cell results", "");
lines.push("| Model | Arm | Freeze | Passed / total | Infra failures |");
lines.push("|---|---|---|---:|---:|");
for (const cell of report.cells) {
  lines.push(`| ${cell.model} | ${cell.arm} | ${cell.freezeId} | ${cell.passed}/${cell.total} | ${cell.infraFailures} |`);
}
lines.push("", "## Paired comparisons (cognitive − kernel-only)", "");
lines.push("| Model | Kernel passed | Cognitive passed | Paired tasks | Mean difference | Paired z | 95% CI | z ≥ 1.96 |");
lines.push("|---|---:|---:|---:|---:|---:|---|---|");
for (const comparison of comparisons) {
  lines.push(`| ${comparison.model} | ${comparison.kernelPassed}/${comparison.total} | ${comparison.cognitivePassed}/${comparison.total} | ${comparison.pairedTasks} | ${safe(comparison.meanDifference)} | ${safe(comparison.pairedZ)} | [${safe(comparison.ci.lower)}, ${safe(comparison.ci.upper)}] | ${comparison.thresholdCleared ? "cleared" : "not cleared"} |`);
}
lines.push("", `**Decision:** ${decision}`, "");
lines.push(`**API cost:** USD ${runningCost.toFixed(8)} across ${cells.reduce((sum, cell) => sum + cell.calls.length, 0)} calls. Per-call entries are in \`cost-ledger.jsonl\`.`, "");
lines.push("## Interpretation", "");
lines.push("These are paired sealed observations on two named models, not a capability claim. The selection z values that motivated the models did not clear 1.96. No promotion, cross-runtime transfer or generalisation follows from this run.", "");
lines.push("## Limitations", "");
for (const limitation of report.limitations) lines.push(`- ${limitation}`);
lines.push("");
writeFileSync(join(OUT, "run-report.md"), lines.join("\n"), "utf8");

console.log(JSON.stringify({ runId: RUN_ID, out: OUT, comparisons, costUsd: report.costUsd, decision }, null, 2));
