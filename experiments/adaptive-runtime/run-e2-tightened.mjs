/**
 * Tightened E2 replication (preregistration-v12-e2-tightened.md).
 * Exact tokenizer-level input matching, separate prompt/completion accounting,
 * declared output-length sensitivity. No sealed access, no capability claim.
 */
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { countTokens } from "gpt-tokenizer";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-e2-tightened-"));
process.env.NTOX_DIR = join(TEMP, "ntox");

const { createCognitiveLayer } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/cognition/index.js`);
const { bootstrapCI, mean, pairedDifferences, stddev } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`);

const RUN_ID = `e2-tightened-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
const COST_LOG = join(OUT, "cost-ledger.jsonl");
const CODE_COMMIT = "4b1795700f760b70bbfe654b06f125f7da2a736d";
const MODELS = (process.env.NTOX_E2_MODELS ?? "openai/gpt-4o-mini,deepseek/deepseek-chat")
  .split(",").map((value) => value.trim()).filter(Boolean);
const SELECTION = join(REPO, "experiments", "adaptive-runtime", "selection", "suite.json");
const VERIFIER = process.env.NTOX_SELECTION_VERIFIER ?? "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed/verify.mjs";
const SEED = 11;
const K = 3;

let runningCost = 0;
function record(event, extra = {}) {
  appendFileSync(COST_LOG, `${JSON.stringify({ at: new Date().toISOString(), runId: RUN_ID, event, callCostUsd: 0, runningCostUsd: Number(runningCost.toFixed(8)), ...extra })}\n`, "utf8");
  console.log(JSON.stringify({ event, ...extra }));
}

const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing");

const suite = JSON.parse(readFileSync(SELECTION, "utf8"));
const layer = createCognitiveLayer({ cognitionEnabled: true, theoryEnabled: false, memoryEnabled: false, mistakesEnabled: false, strategyEnabled: true, storeEnabled: false });
const cognitiveContext = (await layer.beforeStep({ sessionId: "eval", turnId: "context", userMessage: "Solve a deterministic transformation task and report only the final answer." })).prompt;
const contextTokens = countTokens(cognitiveContext);
const filler = Array.from({ length: contextTokens }, () => "neutral").join(" ");
const fillerTokens = countTokens(filler);
if (fillerTokens !== contextTokens) throw new Error(`filler token mismatch: ${fillerTokens} vs ${contextTokens}`);
record("start", { codeCommit: CODE_COMMIT, decisionsFile: "preregistration-v12-e2-tightened.md", models: MODELS, trialsPerArm: suite.tasks.length * K, contextTokens, fillerTokens, tokenizer: "gpt-tokenizer" });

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

function verify(task, answer) {
  const dir = mkdtempSync(join(TEMP, "verify-"));
  const file = join(dir, task.kind === "canonical-json" ? "answer.json" : "answer.txt");
  writeFileSync(file, `${answer}\n`, "utf8");
  const result = spawnSync(process.execPath, [VERIFIER, "--suite", SELECTION, "--task", task.id, "--answer", file], { cwd: dir, encoding: "utf8" });
  return result.status === 0;
}

const trials = [];
for (const model of MODELS) {
  for (const arm of ["learning", "no-learning-equal-compute"]) {
    for (const task of suite.tasks) {
      for (let attempt = 1; attempt <= K; attempt++) {
        const user = `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n`;
        const prefix = arm === "learning" ? cognitiveContext : filler;
        const content = `${prefix}\n\n${user}\nFinal answer:`;
        let response;
        let infraFailure = false;
        try {
          const raw = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({
              model,
              messages: [{ role: "system", content: systemPrompt(task.kind) }, { role: "user", content }],
              temperature: 0.2,
              seed: SEED + attempt,
              max_tokens: 256,
            }),
            signal: AbortSignal.timeout(60000),
          });
          if (!raw.ok) throw new Error(`HTTP ${raw.status}`);
          response = await raw.json();
        } catch (error) {
          infraFailure = true;
          response = null;
          record("model_call_failed", { model, arm, taskId: task.id, attempt, reason: String(error).slice(0, 160) });
        }
        const cost = Number(response?.usage?.cost ?? 0);
        const promptTokens = Number(response?.usage?.prompt_tokens ?? 0);
        const completionTokens = Number(response?.usage?.completion_tokens ?? 0);
        const totalTokens = Number(response?.usage?.total_tokens ?? 0);
        runningCost += cost;
        const text = response?.choices?.[0]?.message?.content ?? "";
        const passed = infraFailure ? false : verify(task, normalizeAnswer(task, text));
        trials.push({ model, arm, taskId: task.id, attempt, passed, infraFailure, promptTokens, completionTokens, totalTokens, cost });
        record("model_call", { model, arm, taskId: task.id, attempt, passed, infraFailure, promptTokens, completionTokens, totalTokens, callCostUsd: cost });
      }
    }
  }
}

function summarize(list) {
  const passed = list.filter((trial) => trial.passed).length;
  return {
    trials: list.length,
    passed,
    passRate: list.length ? passed / list.length : 0,
    promptTokens: list.reduce((sum, trial) => sum + trial.promptTokens, 0),
    completionTokens: list.reduce((sum, trial) => sum + trial.completionTokens, 0),
    totalTokens: list.reduce((sum, trial) => sum + trial.totalTokens, 0),
    costUsd: list.reduce((sum, trial) => sum + trial.cost, 0),
    infraFailures: list.filter((trial) => trial.infraFailure).length,
  };
}

function pairedStats(pairs) {
  const diffs = pairs.map((pair) => pair.treatment.passed ? 1 : 0).map((value, index) => value - (pairs[index].baseline.passed ? 1 : 0));
  const sd = stddev(diffs);
  const z = diffs.length === 0 || sd === 0 ? 0 : mean(diffs) / (sd / Math.sqrt(diffs.length));
  const ci = bootstrapCI(diffs, { seed: 1337, iterations: 2000 });
  return { pairedTrials: pairs.length, pairedZ: Number(z.toFixed(4)), ci: { lower: Number(ci.lower.toFixed(4)), upper: Number(ci.upper.toFixed(4)), mean: Number(ci.mean.toFixed(4)) } };
}

const comparisons = [];
for (const model of MODELS) {
  const learning = trials.filter((trial) => trial.model === model && trial.arm === "learning");
  const control = trials.filter((trial) => trial.model === model && trial.arm === "no-learning-equal-compute");
  const pairs = learning.map((trial) => ({
    baseline: control.find((candidate) => candidate.taskId === trial.taskId && candidate.attempt === trial.attempt),
    treatment: trial,
  })).filter((pair) => pair.baseline);
  const matched = pairs.filter((pair) => Math.abs(pair.baseline.completionTokens - pair.treatment.completionTokens) <= 10);
  const stat = pairedStats(pairs);
  comparisons.push({
    model,
    learning: summarize(learning),
    control: summarize(control),
    primary: stat,
    thresholdCleared: stat.pairedZ >= 1.96,
    promptTokensEqualTrials: pairs.filter((pair) => pair.baseline.promptTokens === pair.treatment.promptTokens).length,
    exploratoryCompletionMatched: pairedStats(matched),
  });
}

const cleared = comparisons.filter((comparison) => comparison.thresholdCleared);
const decision = cleared.length === 0
  ? "NULL: no model cleared the pre-registered threshold"
  : "OBSERVATION: at least one model cleared; two-model consistency and sealed replication required before any claim";

const report = {
  runId: RUN_ID,
  codeCommit: CODE_COMMIT,
  decisionsFile: "preregistration-v12-e2-tightened.md",
  tokenizer: "gpt-tokenizer",
  contextTokens,
  fillerTokens,
  seed: SEED,
  attemptsPerTask: K,
  models: MODELS,
  comparisons,
  costUsd: Number(runningCost.toFixed(8)),
  decision,
  limitations: [
    "One seed and 24 trials per arm, smaller than the original 72",
    "Fixed cognitive prefix, not per-trial adaptive state; no memory or evolution exercised",
    "Input tokens are tokenizer-matched but provider tokenisation can still differ; both counts are logged",
    "Completion tokens differ between arms; exact total-token equality is not claimed",
    "Completion-token-matched sensitivity conditions on a post-treatment variable and is exploratory only",
    "No sealed access, no second runtime, no promotion",
    "Review is agent-performed under explicit operator delegation, not independent human review",
  ],
};
writeFileSync(join(OUT, "e2-report.json"), JSON.stringify(report, null, 2), "utf8");
writeFileSync(join(OUT, "run-report.md"), [
  `# Tightened E2 replication — ${RUN_ID}`, "",
  `**Cognitive prefix:** ${contextTokens} tokens; **filler:** ${fillerTokens} tokens (exact tokenizer match). **Seed:** ${SEED}, ${K} attempts per task.`, "",
  "## Absolute results", "",
  "| Model | Arm | Passed / trials | Pass rate | Prompt tokens | Completion tokens | Total tokens | Cost USD | Infra failures |",
  "|---|---|---:|---:|---:|---:|---:|---:|---:|",
  ...comparisons.flatMap((item) => [
    `| ${item.model} | learning | ${item.learning.passed}/${item.learning.trials} | ${item.learning.passRate.toFixed(4)} | ${item.learning.promptTokens} | ${item.learning.completionTokens} | ${item.learning.totalTokens} | ${item.learning.costUsd.toFixed(6)} | ${item.learning.infraFailures} |`,
    `| ${item.model} | no-learning-equal-compute | ${item.control.passed}/${item.control.trials} | ${item.control.passRate.toFixed(4)} | ${item.control.promptTokens} | ${item.control.completionTokens} | ${item.control.totalTokens} | ${item.control.costUsd.toFixed(6)} | ${item.control.infraFailures} |`,
  ]),
  "", "## Paired comparisons", "",
  "| Model | Paired trials | z | 95% CI | z >= 1.96 | Prompt-token-equal trials | Exploratory matched z |",
  "|---|---:|---:|---|---:|---:|---:|",
  ...comparisons.map((item) => `| ${item.model} | ${item.primary.pairedTrials} | ${item.primary.pairedZ.toFixed(4)} | [${item.primary.ci.lower}, ${item.primary.ci.upper}] | ${item.thresholdCleared ? "cleared" : "not cleared"} | ${item.promptTokensEqualTrials}/${item.primary.pairedTrials} | ${item.exploratoryCompletionMatched.pairedZ.toFixed(4)} (n=${item.exploratoryCompletionMatched.pairedTrials}) |`),
  "", `**Decision:** ${decision}`, "",
  `**API cost:** USD ${runningCost.toFixed(8)}. Full ledger in \`cost-ledger.jsonl\`.`, "",
  "## Limitations", "",
  ...report.limitations.map((item) => `- ${item}`), "",
].join("\n"), "utf8");

console.log(JSON.stringify({ runId: RUN_ID, out: OUT, comparisons: comparisons.map((item) => ({ model: item.model, z: item.primary.pairedZ, promptEqual: item.promptTokensEqualTrials })), decision, costUsd: report.costUsd }, null, 2));
