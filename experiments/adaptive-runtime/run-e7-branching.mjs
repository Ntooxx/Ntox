/**
 * E7 live predictive-branching study (pre-registered in preregistration-v7-e7-branching.md).
 * Uses the shipped runPredictiveBranchingStudy harness with a live world model
 * and answer runner. The sealed controller is the only authority on pass/fail.
 */
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-e7-"));
process.env.NTOX_DIR = join(TEMP, "ntox");

const { runPredictiveBranchingStudy } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/predictive-branching.js`);
const { bootstrapCI, mean, pairedDifferences, stddev } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`);

const RUN_ID = `e7-branching-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, "seal-access"), { recursive: true });
const COST_LOG = join(OUT, "cost-ledger.jsonl");
const CODE_COMMIT = "46d423fd1218c7df288f6c51be2c4ef6491708bb";
const ARTIFACT_COMMIT = "e3cb5bfb312094b94cae6f127889e75c70f63c44";
const DECISIONS = join(REPO, "experiments", "adaptive-runtime", "preregistration-v7-e7-branching.md");
const SCORER = join(REPO, "experiments", "adaptive-runtime", "sealed", "score.mjs");
const SOURCE_STORE = resolve(process.env.NTOX_SOURCE_SEALED_DIR ?? "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed");
const MODELS = (process.env.NTOX_E7_MODELS ?? "inclusionai/lingsante-3.1-air-vl,deepseek/deepseek-chat")
  .split(",").map((value) => value.trim()).filter(Boolean);
const PROCEDURES = {
  direct: "Solve the task directly and output only the final answer.",
  verify: "Solve the task, recompute the result a second way, then output only the final answer.",
  steps: "Work through the required steps briefly, then output only the final answer.",
};
const ACTION_IDS = ["direct", "verify", "steps"];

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
record("start", { codeCommit: CODE_COMMIT, artifactCommit: ARTIFACT_COMMIT, decisionsHash, models: MODELS, k: 3, tokensPerBranch: 12 });

// ---- fresh stores + byte identity + all freezes before calls ----------------
const expectedSuiteHash = hashFile(join(SOURCE_STORE, "suite.json"));
const expectedVerifierHash = hashFile(join(SOURCE_STORE, "verify.mjs"));
const sourceSuite = JSON.parse(readFileSync(join(SOURCE_STORE, "suite.json"), "utf8"));
if (!sourceSuite.reviewedBy) throw new Error("source suite.reviewedBy is null; freeze would be refused");

const cells = [];
for (const model of MODELS) {
  for (const arm of ["K1", "K3"]) {
    const store = mkdtempSync(join(tmpdir(), "ntox-e7-seal-"));
    copyFileSync(join(SOURCE_STORE, "suite.json"), join(store, "suite.json"));
    copyFileSync(join(SOURCE_STORE, "verify.mjs"), join(store, "verify.mjs"));
    const suiteHash = hashFile(join(store, "suite.json"));
    const verifierHash = hashFile(join(store, "verify.mjs"));
    if (suiteHash !== expectedSuiteHash || verifierHash !== expectedVerifierHash) throw new Error(`${model}/${arm}: copy hash mismatch`);
    if (existsSync(join(store, "freeze.json"))) throw new Error(`${model}/${arm}: store already frozen`);
    const answerDir = join(TEMP, "answers", `${model.replace(/[^\w-]/g, "_")}__${arm}`);
    mkdirSync(answerDir, { recursive: true });
    cells.push({ model, arm, store, suiteHash, verifierHash, answerDir });
  }
}

for (const cell of cells) {
  const env = { ...process.env, NTOX_SEALED_DIR: cell.store, NTOX_SEAL_TOKEN: token };
  const freeze = spawnSync(process.execPath, [SCORER, "freeze", "--decisions", DECISIONS], { cwd: REPO, env, encoding: "utf8" });
  if (freeze.status !== 0) throw new Error(`freeze refused for ${cell.model}/${cell.arm}: ${freeze.stderr}`);
  const result = JSON.parse(freeze.stdout);
  if (result.decisionsHash !== decisionsHash || result.suiteHash !== cell.suiteHash || result.verifierHash !== cell.verifierHash) {
    throw new Error(`${cell.model}/${cell.arm}: freeze pin mismatch`);
  }
  cell.freezeId = result.id;
  cell.frozenAt = result.frozenAt;
  record("freeze", { model: cell.model, arm: cell.arm, freezeId: cell.freezeId });
}
record("all_frozen_before_calls", { freezeIds: cells.map((cell) => cell.freezeId) });

// ---- model calls ------------------------------------------------------------
async function apiCall(model, messages, temperature, maxTokens, seed) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, temperature, seed, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(`HTTP ${response.status}: ${body.error?.message?.slice(0, 120) ?? "unknown"}`);
  }
  const body = await response.json();
  const cost = Number(body.usage?.cost ?? 0);
  runningCost += cost;
  return { text: body.choices?.[0]?.message?.content ?? "", cost, tokens: body.usage?.total_tokens ?? 0 };
}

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

const chosenByModel = new Map();
let cellStudy;

for (const model of MODELS) {
  chosenByModel.set(model, []);
  const world = {
    imagine: async (action) => {
      let text = "";
      let tokens = 0;
      let failed = false;
      for (let attempt = 1; attempt <= 3 && !text; attempt++) {
        try {
          const response = await apiCall(
            model,
            [
              { role: "system", content: "Estimate the progress and risk of the proposed procedure for the task. Reply with compact JSON only, no other text." },
              { role: "user", content: `${action.description}\n\nReply with {"progress":0..1,"risk":0..1,"explanation":"short reason"}` },
            ],
            0,
            64,
            101,
          );
          text = response.text;
          tokens = response.tokens;
          if (attempt > 1) record("world_retry_success", { model, actionId: action.id, attempt });
        } catch (error) {
          failed = true;
          record("world_call_failed", { model, actionId: action.id, attempt, reason: String(error).slice(0, 200) });
        }
      }
      let progress = 0.5;
      let risk = 0.5;
      let parsed = false;
      try {
        const match = text.match(/\{[\s\S]*\}/);
        const value = JSON.parse(match ? match[0] : text);
        progress = Math.max(0, Math.min(1, Number(value.progress)));
        risk = Math.max(0, Math.min(1, Number(value.risk)));
        parsed = Number.isFinite(progress) && Number.isFinite(risk);
      } catch {
        parsed = false;
      }
      if (!parsed) record("world_parse_fallback", { model, actionId: action.id, reason: "unparseable estimate; used 0.5/0.5" });
      record("world_imagine", { model, actionId: action.id, progress, risk, parsed, apiTokens: tokens, failed });
      return { progress, risk, explanation: "model estimate" };
    },
  };

  const tasks = sourceSuite.tasks.map((task) => ({
    id: task.id,
    actions: ACTION_IDS.map((id) => ({
      id,
      description: `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n\nProcedure: ${PROCEDURES[id]}`,
    })),
    expectedActionId: "direct",
    sealedTask: task,
  }));

  const runner = {
    run: async (task, plan) => {
      const cell = cells.find((candidate) => candidate.model === model && candidate.arm === (plan.k === 1 ? "K1" : "K3"));
      const chosen = plan.chosen ?? "direct";
      chosenByModel.get(model).push({ taskId: task.id, arm: cell.arm, chosen, k: plan.k });
      let text = "";
      let tokens = 0;
      let failed = false;
      for (let attempt = 1; attempt <= 3 && !text; attempt++) {
        try {
          const response = await apiCall(
            model,
            [
              { role: "system", content: systemPrompt(task.sealedTask.kind) },
              { role: "user", content: `${PROCEDURES[chosen] ?? PROCEDURES.direct}\n\n${task.sealedTask.prompt}\n\nInput:\n${JSON.stringify(task.sealedTask.input)}\nFinal answer:` },
            ],
            0.2,
            256,
            101,
          );
          text = response.text;
          tokens = response.tokens;
          if (attempt > 1) record("answer_retry_success", { model, arm: cell.arm, taskId: task.id, attempt });
        } catch (error) {
          failed = true;
          record("answer_call_failed", { model, arm: cell.arm, taskId: task.id, attempt, reason: String(error).slice(0, 200) });
        }
      }
      writeFileSync(
        join(cell.answerDir, `${task.sealedTask.id}.${task.sealedTask.kind === "canonical-json" ? "json" : "txt"}`),
        `${normalizeAnswer(task.sealedTask, text)}\n`,
        "utf8",
      );
      record("answer_task", { model, arm: cell.arm, taskId: task.id, chosen, k: plan.k, apiTokens: tokens, failed });
      return { passed: false, tokens };
    },
  };

  cellStudy = await runPredictiveBranchingStudy({ tasks, world, runner, k: 3, tokensPerBranch: 12 });
  for (const cell of cells.filter((candidate) => candidate.model === model)) {
    cell.harness = cellStudy;
  }
}

// ---- score each freeze exactly once ----------------------------------------
for (const cell of cells) {
  const env = { ...process.env, NTOX_SEALED_DIR: cell.store, NTOX_SEAL_TOKEN: token };
  const score = spawnSync(process.execPath, [SCORER, "score", "--answers", cell.answerDir, "--run-id", `${RUN_ID}::${cell.model}::${cell.arm}`], {
    cwd: REPO, env, encoding: "utf8",
  });
  if (score.status !== 0) throw new Error(`score refused for ${cell.model}/${cell.arm}: ${score.stderr}`);
  cell.report = JSON.parse(score.stdout);
  copyFileSync(join(cell.store, "access-log.jsonl"), join(OUT, "seal-access", `${cell.model.replace(/[^\w-]/g, "_")}__${cell.arm}.jsonl`));
  record("score", { model: cell.model, arm: cell.arm, freezeId: cell.freezeId, passed: cell.report.passed, total: cell.report.total });
}

// ---- paired statistics ------------------------------------------------------
const comparisons = [];
for (const model of MODELS) {
  const base = cells.find((cell) => cell.model === model && cell.arm === "K1");
  const treat = cells.find((cell) => cell.model === model && cell.arm === "K3");
  const passed = (cell) => new Map(cell.report.results.map((result) => [result.taskId, result.passed ? 1 : 0]));
  const basePass = passed(base);
  const treatPass = passed(treat);
  const ids = [...basePass.keys()].filter((id) => treatPass.has(id)).sort();
  const diffs = pairedDifferences(ids.map((id) => basePass.get(id)), ids.map((id) => treatPass.get(id)));
  const sd = stddev(diffs);
  const z = diffs.length === 0 || sd === 0 ? 0 : mean(diffs) / (sd / Math.sqrt(diffs.length));
  const ci = bootstrapCI(diffs, { seed: 1337, iterations: 2000 });
  comparisons.push({
    model,
    baselinePassed: base.report.passed,
    treatmentPassed: treat.report.passed,
    total: base.report.total,
    meanDifference: Number(ci.mean.toFixed(4)),
    pairedZ: Number(z.toFixed(4)),
    ci: { lower: Number(ci.lower.toFixed(4)), upper: Number(ci.upper.toFixed(4)) },
    thresholdCleared: Number(z.toFixed(4)) >= 1.96,
  });
}

const cleared = comparisons.filter((comparison) => comparison.thresholdCleared);
const decision = cleared.length === 0
  ? "NULL: no model cleared the pre-registered threshold"
  : "OBSERVATION: at least one model cleared; two-model consistency and review still required before any claim";

const report = {
  runId: RUN_ID,
  codeCommit: CODE_COMMIT,
  artifactCommit: ARTIFACT_COMMIT,
  decisionsFile: "preregistration-v7-e7-branching.md",
  decisionsHash,
  tokenHash: sha256(token),
  suiteHash: expectedSuiteHash,
  verifierHash: expectedVerifierHash,
  suiteReviewedBy: sourceSuite.reviewedBy,
  design: { k: 3, tokensPerBranch: 12, riskWeight: 0.5, temperature: 0.5, procedures: PROCEDURES, worldSeed: 101, answerSeed: 101 },
  cells: cells.map((cell) => ({
    model: cell.model,
    arm: cell.arm,
    freezeId: cell.freezeId,
    passed: cell.report.passed,
    total: cell.report.total,
    perTask: cell.report.results.map((result) => ({ taskId: result.taskId, passed: result.passed, infraFailure: result.infraFailure })),
    harness: {
      equalBudget: cell.harness.equalBudget,
      tokens: cell.harness.arms.find((arm) => arm.k === (cell.arm === "K1" ? 1 : 3))?.tokens ?? 0,
      paddedTokens: cell.harness.arms.find((arm) => arm.k === (cell.arm === "K1" ? 1 : 3))?.paddedTokens ?? 0,
      memory: cell.harness.memory,
    },
  })),
  chosenByModel: Object.fromEntries(chosenByModel),
  comparisons,
  costUsd: Number(runningCost.toFixed(8)),
  decision,
  limitations: [
    "Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty",
    "Arms differ in both number of imagined branches and the procedure that may be selected; not a pure K manipulation",
    "The world model is the same model that answers; imagination compute is part of the treatment",
    "Equal budget holds at harness accounting level, not API token level; K=3 makes more model calls",
    "Progress and risk estimates are self-reported and uncalibrated",
    "K=1 answer per task; no latency analysis",
    "Senior review is agent-performed under explicit operator delegation, not independent human review",
    "No second runtime: no DSH/Kilo CLI binary available",
  ],
};
writeFileSync(join(OUT, "e7-report.json"), JSON.stringify(report, null, 2), "utf8");

const safe = (value, digits = 4) => (typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "n/a");
const lines = [];
lines.push(`# E7 live predictive branching — ${RUN_ID}`, "");
lines.push(`**Decisions:** preregistration-v7-e7-branching.md (\`${decisionsHash}\`) · **Code commit:** ${CODE_COMMIT}`, "");
lines.push("## Absolute sealed results and harness accounting", "");
lines.push("| Model | Arm | Freeze | Passed / total | Harness tokens | Padded tokens |");
lines.push("|---|---|---|---:|---:|---:|");
for (const cell of report.cells) {
  lines.push(`| ${cell.model} | ${cell.arm} | ${cell.freezeId} | ${cell.passed}/${cell.total} | ${cell.harness.tokens} | ${cell.harness.paddedTokens} |`);
}
lines.push("", "## Paired comparisons (K=3 − K=1)", "");
lines.push("| Model | K=1 | K=3 | Paired z | 95% CI | z ≥ 1.96 |");
lines.push("|---|---:|---:|---:|---|---|");
for (const cmp of comparisons) {
  lines.push(`| ${cmp.model} | ${cmp.baselinePassed}/${cmp.total} | ${cmp.treatmentPassed}/${cmp.total} | ${safe(cmp.pairedZ)} | [${safe(cmp.ci.lower)}, ${safe(cmp.ci.upper)}] | ${cmp.thresholdCleared ? "cleared" : "not cleared"} |`);
}
lines.push("", `**Decision:** ${decision}`, "");
lines.push(`**API cost:** USD ${runningCost.toFixed(8)}. Full per-call ledger in \`cost-ledger.jsonl\`.`, "");
lines.push("## Interpretation", "");
lines.push("These are paired sealed observations on two named models, not a capability claim. Harness-reported pass values are placeholders; the authoritative pass result comes from the sealed controller. No promotion or generalisation follows.", "");
lines.push("## Limitations", "");
for (const limitation of report.limitations) lines.push(`- ${limitation}`);
lines.push("");
writeFileSync(join(OUT, "run-report.md"), lines.join("\n"), "utf8");

console.log(JSON.stringify({ runId: RUN_ID, out: OUT, comparisons, costUsd: report.costUsd, decision }, null, 2));
