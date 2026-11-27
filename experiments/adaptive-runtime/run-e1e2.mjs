/**
 * E1/E2 selection run plus one sealed confirmation, using live OpenRouter models.
 * Pre-registered in preregistration-v1.md: 8 tasks, K=3 attempts, 3 seeds,
 * paired per task, absolute rates + CI + cost. No sealed task is read before freeze.
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-adaptive-run-"));
process.env.NTOX_DIR = join(TEMP, "ntox"); // isolate stores before module import

const { createCognitiveLayer } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/cognition/index.js`);
const { bootstrapCI, mean, pairedDifferences, stddev } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`);

const RUN_ID = `e1e2-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
mkdirSync(join(TEMP, "work"), { recursive: true });

const SMOKE = process.env.NTOX_RUN_SMOKE === "1";
const SEALED_ENABLED = process.env.NTOX_RUN_SEALED !== "0";
const MODELS = process.env.NTOX_RUN_MODELS
  ? process.env.NTOX_RUN_MODELS.split(",").map((value) => value.trim()).filter(Boolean)
  : SMOKE
    ? ["openai/gpt-4o-mini"]
    : ["openai/gpt-4o-mini", "deepseek/deepseek-chat"];
const ARMS = {
  "kernel-only": "no cognitive context and no filler",
  cognitive: "cognitive layer context injected",
  "no-learning-equal-compute": "neutral filler matched to cognitive context tokens",
};
const K = Number(process.env.NTOX_RUN_K ?? (SMOKE ? 1 : 3));
const SEEDS = process.env.NTOX_RUN_SEEDS
  ? process.env.NTOX_RUN_SEEDS.split(",").map((value) => Number(value.trim()))
  : SMOKE
    ? [11]
    : [11, 23, 37];

const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing; cannot run treatment");

const selection = JSON.parse(readFileSync(join(REPO, "experiments", "adaptive-runtime", "selection", "suite.json"), "utf8"));
const VERIFIER = "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed/verify.mjs";
const SEALED_SUITE = "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed/suite.json";
const SCORER = join(REPO, "experiments", "adaptive-runtime", "sealed", "score.mjs");
const DECISIONS = join(REPO, "experiments", "adaptive-runtime", "preregistration-v1.md");

const layer = createCognitiveLayer({ cognitionEnabled: true, theoryEnabled: false, memoryEnabled: false, mistakesEnabled: false, strategyEnabled: true, storeEnabled: false });
const cognitiveContext = (await layer.beforeStep({
  sessionId: "eval",
  turnId: "context",
  userMessage: "Solve a deterministic transformation task and report only the final answer.",
})).prompt;
const contextTokens = estimateTokens(cognitiveContext);
const filler = Array.from({ length: contextTokens }, () => "neutral").join(" ");

function estimateTokens(text) {
  const trimmed = String(text).trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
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

async function callModel(model, messages, seed) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      seed,
      max_tokens: 256,
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(`model ${model} HTTP ${response.status}: ${body.error?.message?.slice(0, 120) ?? "unknown"}`);
  }
  const body = await response.json();
  return { text: body.choices?.[0]?.message?.content ?? "", usage: body.usage ?? {} };
}

function verify(task, answer, suitePath) {
  const dir = mkdtempSync(join(TEMP, "verify-"));
  const path = join(dir, task.kind === "canonical-json" ? "answer.json" : "answer.txt");
  writeFileSync(path, `${answer}\n`, "utf8");
  const result = spawnSync(process.execPath, [VERIFIER, "--suite", suitePath, "--task", task.id, "--answer", path], {
    cwd: dir,
    encoding: "utf8",
  });
  return result.status === 0;
}

async function runTrial({ model, arm, task, attempt, seed, suitePath }) {
  const user = `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n`;
  const context = arm === "cognitive" ? cognitiveContext : arm === "no-learning-equal-compute" ? filler : "";
  const content = context ? `${context}\n\n${user}\nFinal answer:` : `${user}\nFinal answer:`;
  let response;
  try {
    response = await callModel(model, [
      { role: "system", content: systemPrompt(task.kind) },
      { role: "user", content },
    ], seed + attempt);
  } catch (error) {
    return { taskId: task.id, arm, model, attempt, seed, passed: false, infraFailure: true, error: String(error).slice(0, 200), tokens: 0, cost: 0 };
  }
  const answer = normalizeAnswer(task, response.text);
  const passed = verify(task, answer, suitePath);
  return {
    taskId: task.id,
    arm,
    model,
    attempt,
    seed,
    passed,
    infraFailure: false,
    tokens: response.usage.total_tokens ?? 0,
    cost: response.usage.cost ?? 0,
    contextTokens: arm === "kernel-only" ? 0 : contextTokens,
  };
}

async function mapLimit(items, limit, fn) {
  const result = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      result[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: limit }, worker));
  return result;
}

function summarize(trials) {
  const total = trials.length;
  const passed = trials.filter((trial) => trial.passed).length;
  const perTask = new Map();
  for (const trial of trials) {
    const entry = perTask.get(trial.taskId) ?? { passed: 0, total: 0, infra: 0 };
    entry.total++;
    entry.passed += trial.passed ? 1 : 0;
    entry.infra += trial.infraFailure ? 1 : 0;
    perTask.set(trial.taskId, entry);
  }
  return {
    trials: total,
    passRate: total ? passed / total : 0,
    infrastructureFailures: trials.filter((trial) => trial.infraFailure).length,
    tokens: trials.reduce((sum, trial) => sum + trial.tokens, 0),
    costUsd: Number(trials.reduce((sum, trial) => sum + trial.cost, 0).toFixed(6)),
    perTask: Object.fromEntries([...perTask].sort()),
  };
}

/**
 * pairedDifferences(baseline, treatment) returns treatment - baseline, so
 * pairedCompare(A, B) yields B - A. Callers pass (second-named arm, first-named
 * arm) to report the first-named comparison, e.g. (kernel, cognitive) for
 * "cognitive - kernel".
 */
function pairedCompare(trialsA, trialsB) {
  const perTask = (trials) => {
    const map = new Map();
    for (const trial of trials) {
      const entry = map.get(trial.taskId) ?? { passed: 0, total: 0 };
      entry.total++;
      entry.passed += trial.passed ? 1 : 0;
      map.set(trial.taskId, entry);
    }
    return map;
  };
  const a = perTask(trialsA);
  const b = perTask(trialsB);
  const ids = [...a.keys()].filter((id) => b.has(id)).sort();
  const diffs = pairedDifferences(ids.map((id) => a.get(id).passed / a.get(id).total), ids.map((id) => b.get(id).passed / b.get(id).total));
  const sd = stddev(diffs);
  const z = diffs.length === 0 || sd === 0 ? 0 : mean(diffs) / (sd / Math.sqrt(diffs.length));
  return { pairedTasks: ids.length, pairedZ: Number(z.toFixed(4)), ci: bootstrapCI(diffs, { seed: 1337, iterations: 2000 }) };
}

const trials = [];
for (const model of MODELS) {
  for (const arm of Object.keys(ARMS)) {
    const items = [];
    for (const task of (SMOKE ? selection.tasks.slice(0, 2) : selection.tasks)) {
      for (let attempt = 1; attempt <= K; attempt++) {
        for (const seed of SEEDS) items.push({ model, arm, task, attempt, seed, suitePath: join(REPO, "experiments", "adaptive-runtime", "selection", "suite.json") });
      }
    }
    const armTrials = await mapLimit(items, 4, runTrial);
    trials.push(...armTrials);
    console.log(`[${model}][${arm}] ${armTrials.filter((t) => t.passed).length}/${armTrials.length}`);
  }
}
writeFileSync(join(OUT, "trials.jsonl"), trials.map((trial) => JSON.stringify(trial)).join("\n") + "\n", "utf8");

const arms = {};
for (const model of MODELS) {
  for (const arm of Object.keys(ARMS)) {
    const subset = trials.filter((trial) => trial.model === model && trial.arm === arm);
    arms[`${model}::${arm}`] = summarize(subset);
  }
}
const comparisons = {};
for (const model of MODELS) {
  // pairedCompare(A, B) computes B - A; pass the second-named arm first.
  comparisons[`${model}::E1 cognitive-kernel`] = pairedCompare(
    trials.filter((t) => t.model === model && t.arm === "kernel-only"),
    trials.filter((t) => t.model === model && t.arm === "cognitive"),
  );
  comparisons[`${model}::E2 learning-equalcompute`] = pairedCompare(
    trials.filter((t) => t.model === model && t.arm === "no-learning-equal-compute"),
    trials.filter((t) => t.model === model && t.arm === "cognitive"),
  );
}

const selectionReport = {
  runId: RUN_ID,
  generatedAt: new Date().toISOString(),
  commit: spawnSync("git", ["-C", REPO, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim(),
  models: MODELS,
  arms: ARMS,
  design: { attemptsPerTask: K, seeds: SEEDS, tasksPerCell: (SMOKE ? 2 : selection.tasks.length) * K * SEEDS.length, sealedEnabled: SEALED_ENABLED },
  preRegistration: "preregistration-v1.md",
  contextTokens,
  tokenEstimator: "whitespace-delimited tokens for filler; exact API usage for cost",
  armsSummary: arms,
  comparisons,
  allTrials: trials.length,
};
writeFileSync(join(OUT, "selection-report.json"), JSON.stringify(selectionReport, null, 2), "utf8");
console.log(`selection report -> ${join(OUT, "selection-report.json")}`);

// Decide the sealed configuration from selection data only.
const best = Object.entries(comparisons).sort((a, b) => b[1].pairedZ - a[1].pairedZ)[0];
const decided = {
  selectedComparison: best[0],
  pairedZ: best[1].pairedZ,
  decision: "sealed confirmation with the arm named first in the selected comparison",
  sealedNotReadDuringSelection: true,
};
writeFileSync(join(OUT, "decision.json"), JSON.stringify(decided, null, 2), "utf8");

if (SMOKE) {
  console.log(JSON.stringify({ runId: RUN_ID, out: OUT, smoke: true, comparison: decided, sealed: "skipped" }, null, 2));
} else if (!SEALED_ENABLED) {
  console.log(JSON.stringify({ runId: RUN_ID, out: OUT, smoke: false, comparison: decided, sealed: "skipped by NTOX_RUN_SEALED=0" }, null, 2));
} else {
  // Freeze once, then score the sealed suite exactly once.
  const token = `seal-${randomUUID()}`;
  const freezeEnv = { ...process.env, NTOX_SEAL_TOKEN: token };
  const freeze = spawnSync(process.execPath, [SCORER, "freeze", "--decisions", DECISIONS], { cwd: REPO, env: freezeEnv, encoding: "utf8" });
  if (freeze.status !== 0) throw new Error(`freeze refused: ${freeze.stderr}`);

  const sealed = JSON.parse(readFileSync(SEALED_SUITE, "utf8"));
  const answerDir = join(TEMP, "sealed-answers");
  mkdirSync(answerDir, { recursive: true });
  const selectedModel = best[0].split("::")[0];
  const selectedArm = "cognitive";
  for (const task of sealed.tasks) {
    const user = `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n`;
    const response = await callModel(selectedModel, [
      { role: "system", content: systemPrompt(task.kind) },
      { role: "user", content: `${cognitiveContext}\n\n${user}\nFinal answer:` },
    ], 101);
    const file = join(answerDir, `${task.id}.${task.kind === "canonical-json" ? "json" : "txt"}`);
    writeFileSync(file, `${normalizeAnswer(task, response.text)}\n`, "utf8");
  }
  const score = spawnSync(process.execPath, [SCORER, "score", "--answers", answerDir, "--run-id", RUN_ID], { cwd: REPO, env: freezeEnv, encoding: "utf8" });
  if (score.status !== 0) throw new Error(`sealed score refused: ${score.stderr}`);
  const sealedReport = JSON.parse(score.stdout);
  writeFileSync(join(OUT, "sealed-report.json"), JSON.stringify({ ...sealedReport, selectedModel, selectedArm, tokenHash: createHash("sha256").update(token).digest("hex") }, null, 2), "utf8");

  console.log(JSON.stringify({ runId: RUN_ID, out: OUT, comparison: decided, sealed: { passed: sealedReport.passed, total: sealedReport.total } }, null, 2));
}
