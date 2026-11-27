/**
 * E7 rerun with two format-capable models (preregistration-v9-e7-valid-models.md).
 * Tighter world-model output contract, explicit empty-response accounting and
 * pre-scoring validity gates. No score is requested if V1 or V2 fails.
 */
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-e7v9-"));
process.env.NTOX_DIR = join(TEMP, "ntox");

const { runPredictiveBranchingStudy } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/predictive-branching.js`);
const { bootstrapCI, mean, pairedDifferences, stddev } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`);

const RUN_ID = `e7-branching-v9-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, "seal-access"), { recursive: true });
const COST_LOG = join(OUT, "cost-ledger.jsonl");
const CODE_COMMIT = "d5d89f9f8a326fdedad581c45f840066193c3e9f";
const DECISIONS = join(REPO, "experiments", "adaptive-runtime", "preregistration-v9-e7-valid-models.md");
const SCORER = join(REPO, "experiments", "adaptive-runtime", "sealed", "score.mjs");
const SOURCE_STORE = resolve(process.env.NTOX_SOURCE_SEALED_DIR ?? "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed");
const MODELS = (process.env.NTOX_E7_MODELS ?? "deepseek/deepseek-chat,openai/gpt-4o-mini")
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
record("start", { codeCommit: CODE_COMMIT, decisionsHash, models: MODELS, k: 3, tokensPerBranch: 12, validityGates: ["V1 parse reliability <=2 of 64", "V2 differentiated K=3 scores in both models"] });

// ---- fresh stores + byte identity + all freezes before calls ----------------
const expectedSuiteHash = hashFile(join(SOURCE_STORE, "suite.json"));
const expectedVerifierHash = hashFile(join(SOURCE_STORE, "verify.mjs"));
const sourceSuite = JSON.parse(readFileSync(join(SOURCE_STORE, "suite.json"), "utf8"));
if (!sourceSuite.reviewedBy) throw new Error("source suite.reviewedBy is null; freeze would be refused");

const cells = [];
for (const model of MODELS) {
  for (const arm of ["K1", "K3"]) {
    const store = mkdtempSync(join(tmpdir(), "ntox-e7v9-seal-"));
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

const clamp01 = (value) => Math.max(0, Math.min(1, value));
function parseEstimate(text) {
  const matches = String(text ?? "").match(/[-+]?\d*\.?\d+/g);
  if (!matches || matches.length < 2) return null;
  const progress = Number(matches[0]);
  const risk = Number(matches[1]);
  if (!Number.isFinite(progress) || !Number.isFinite(risk)) return null;
  return { progress: clamp01(progress), risk: clamp01(risk) };
}

const worldImaginations = [];
const chosenByModel = new Map();
let cellStudy;

for (const model of MODELS) {
  chosenByModel.set(model, []);
  const world = {
    imagine: async (action) => {
      let text = "";
      let tokens = 0;
      let emptyRetries = 0;
      let exhausted = false;
      for (let attempt = 1; attempt <= 3 && !text.trim(); attempt++) {
        try {
          const response = await apiCall(
            model,
            [
              { role: "system", content: "Reply with exactly two decimal numbers separated by a comma, nothing else. Format: progress,risk (each between 0 and 1). Example: 0.8,0.2" },
              { role: "user", content: `${action.description}\n\nprogress,risk =` },
            ],
            0,
            16,
            101,
          );
          text = response.text;
          tokens = response.tokens;
          if (attempt > 1) {
            emptyRetries++;
            record("empty_response_retry", { model, actionId: action.id, attempt });
          }
        } catch (error) {
          exhausted = true;
          record("world_call_failed", { model, actionId: action.id, attempt, reason: String(error).slice(0, 200) });
        }
      }
      if (!text.trim()) exhausted = true;
      const estimate = parseEstimate(text);
      const parsed = estimate !== null;
      const outcome = {
        model,
        actionId: action.id,
        parsed,
        progress: estimate?.progress ?? 0.5,
        risk: estimate?.risk ?? 0.5,
        rawText: text.slice(0, 200),
        apiTokens: tokens,
        emptyRetries,
        exhausted,
      };
      worldImaginations.push(outcome);
      record("world_imagine", outcome);
      return { progress: outcome.progress, risk: outcome.risk, explanation: "model estimate" };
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
      const scores = plan.scores.map((score) => ({ actionId: score.actionId, progress: score.progress, risk: score.risk, utility: score.utility }));
      chosenByModel.get(model).push({ taskId: task.id, arm: cell.arm, chosen, k: plan.k, scores });
      let text = "";
      let tokens = 0;
      let emptyRetries = 0;
      for (let attempt = 1; attempt <= 3 && !text.trim(); attempt++) {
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
          if (attempt > 1) {
            emptyRetries++;
            record("empty_response_retry", { model, arm: cell.arm, taskId: task.id, attempt });
          }
        } catch (error) {
          record("answer_call_failed", { model, arm: cell.arm, taskId: task.id, attempt, reason: String(error).slice(0, 200) });
        }
      }
      writeFileSync(
        join(cell.answerDir, `${task.sealedTask.id}.${task.sealedTask.kind === "canonical-json" ? "json" : "txt"}`),
        `${normalizeAnswer(task.sealedTask, text)}\n`,
        "utf8",
      );
      record("answer_task", { model, arm: cell.arm, taskId: task.id, chosen, k: plan.k, apiTokens: tokens, emptyRetries });
      return { passed: false, tokens };
    },
  };

  cellStudy = await runPredictiveBranchingStudy({ tasks, world, runner, k: 3, tokensPerBranch: 12 });
  for (const cell of cells.filter((candidate) => candidate.model === model)) cell.harness = cellStudy;
}

// ---- pre-scoring validity gates ---------------------------------------------
const parseFailures = worldImaginations.filter((item) => !item.parsed);
const differentiatedByModel = {};
for (const model of MODELS) {
  differentiatedByModel[model] = chosenByModel
    .get(model)
    .filter((item) => item.arm === "K3")
    .filter((item) => new Set(item.scores.map((score) => `${score.progress}:${score.risk}`)).size > 1).length;
}
const v1 = parseFailures.length <= 2;
const v2 = MODELS.every((model) => differentiatedByModel[model] >= 1);
const valid = v1 && v2;
record("validity_gates", {
  worldImaginations: worldImaginations.length,
  parseFailures: parseFailures.length,
  parseFailureIds: parseFailures.map((item) => `${item.model}:${item.actionId}`),
  differentiatedByModel,
  v1,
  v2,
  valid,
});

if (!valid) {
  const invalidReport = {
    runId: RUN_ID,
    codeCommit: CODE_COMMIT,
    decisionsFile: "preregistration-v9-e7-valid-models.md",
    decisionsHash,
    tokenHash: sha256(token),
    suiteHash: expectedSuiteHash,
    verifierHash: expectedVerifierHash,
    valid: false,
    reason: !v1 ? "V1 failed: parse failures exceeded 2 of 64" : "V2 failed: no differentiated K=3 candidate scores in at least one model",
    parseFailures: parseFailures.length,
    differentiatedByModel,
    worldImaginations,
    chosenByModel: Object.fromEntries(chosenByModel),
    costUsd: Number(runningCost.toFixed(8)),
    note: "No score was requested. The run is invalid; no paired result and no claim follows.",
  };
  writeFileSync(join(OUT, "e9-invalid-report.json"), JSON.stringify(invalidReport, null, 2), "utf8");
  writeFileSync(join(OUT, "run-report.md"), `# E7 rerun — INVALID\n\nRun ${RUN_ID}. ${invalidReport.reason}. No sealed score was requested; see \`e9-invalid-report.json\` and \`cost-ledger.jsonl\`. No result or claim follows.\n`, "utf8");
  console.log(JSON.stringify({ runId: RUN_ID, out: OUT, valid: false, reason: invalidReport.reason, costUsd: reportCost() }, null, 2));
  process.exit(0);
}

function reportCost() { return Number(runningCost.toFixed(8)); }

// ---- score each freeze exactly once -----------------------------------------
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
  decisionsFile: "preregistration-v9-e7-valid-models.md",
  decisionsHash,
  tokenHash: sha256(token),
  suiteHash: expectedSuiteHash,
  verifierHash: expectedVerifierHash,
  valid: true,
  validity: { parseFailures: parseFailures.length, differentiatedByModel },
  design: { k: 3, tokensPerBranch: 12, procedures: PROCEDURES, worldFormat: "progress,risk", worldMaxTokens: 16, worldSeed: 101 },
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
    },
  })),
  chosenByModel: Object.fromEntries(chosenByModel),
  worldImaginations,
  comparisons,
  costUsd: Number(runningCost.toFixed(8)),
  decision,
  limitations: [
    "Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty",
    "V2 establishes differentiated scores, not selection of a non-default procedure",
    "Arms differ in both branch count and potentially selected procedure; not a pure K manipulation",
    "The world model is the same model that answers; imagination compute is part of the treatment",
    "Equal budget holds at harness accounting level, not API token level",
    "Progress and risk estimates are self-reported and uncalibrated",
    "K=1 answer per task; no latency analysis",
    "Senior review is agent-performed under explicit operator delegation, not independent human review",
    "No second runtime",
  ],
};
writeFileSync(join(OUT, "e9-report.json"), JSON.stringify(report, null, 2), "utf8");

const safe = (value, digits = 4) => (typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "n/a");
const lines = [];
lines.push(`# E7 rerun (v9) — ${RUN_ID}`, "");
lines.push(`**Decisions:** preregistration-v9-e7-valid-models.md (\`${decisionsHash}\`) · **Code commit:** ${CODE_COMMIT}`, "");
lines.push(`**Validity:** V1 parse failures ${parseFailures.length}/64; V2 differentiated K=3 tasks ${MODELS.map((model) => `${model}=${differentiatedByModel[model]}`).join(", ")}`, "");
lines.push("## Absolute sealed results", "");
lines.push("| Model | Arm | Freeze | Passed / total | Harness tokens | Padded |");
lines.push("|---|---|---|---:|---:|---:|");
for (const cell of report.cells) lines.push(`| ${cell.model} | ${cell.arm} | ${cell.freezeId} | ${cell.passed}/${cell.total} | ${cell.harness.tokens} | ${cell.harness.paddedTokens} |`);
lines.push("", "## Paired comparisons (K=3 − K=1)", "");
lines.push("| Model | K=1 | K=3 | Paired z | 95% CI | z ≥ 1.96 |");
lines.push("|---|---:|---:|---:|---|---|");
for (const cmp of comparisons) lines.push(`| ${cmp.model} | ${cmp.baselinePassed}/${cmp.total} | ${cmp.treatmentPassed}/${cmp.total} | ${safe(cmp.pairedZ)} | [${safe(cmp.ci.lower)}, ${safe(cmp.ci.upper)}] | ${cmp.thresholdCleared ? "cleared" : "not cleared"} |`);
lines.push("", `**Decision:** ${decision}`, "");
lines.push(`**API cost:** USD ${runningCost.toFixed(8)}. Full ledger in \`cost-ledger.jsonl\`.`, "");
lines.push("## Limitations", "");
for (const limitation of report.limitations) lines.push(`- ${limitation}`);
lines.push("");
writeFileSync(join(OUT, "run-report.md"), lines.join("\n"), "utf8");

console.log(JSON.stringify({ runId: RUN_ID, out: OUT, valid: true, comparisons, costUsd: report.costUsd, decision }, null, 2));
