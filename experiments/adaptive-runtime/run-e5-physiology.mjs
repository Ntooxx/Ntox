/**
 * E5 live physiology ablation (pre-registered in preregistration-v6-e5-physiology.md).
 * Uses the shipped runPhysiologyArms harness with a live model runner; the sealed
 * controller is the only authority on pass/fail. One freeze and one score per cell.
 */
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-e5-"));
process.env.NTOX_DIR = join(TEMP, "ntox");

const { createMemoryStore } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/memory/physiology.js`);
const { runPhysiologyArms } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/memory-physiology.js`);
const { bootstrapCI, mean, pairedDifferences, stddev } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`);

const RUN_ID = `e5-physiology-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, "seal-access"), { recursive: true });
const COST_LOG = join(OUT, "cost-ledger.jsonl");
const CODE_COMMIT = "46d423fd1218c7df288f6c51be2c4ef6491708bb";
const ARTIFACT_COMMIT = "e3cb5bfb312094b94cae6f127889e75c70f63c44";
const DECISIONS = join(REPO, "experiments", "adaptive-runtime", "preregistration-v6-e5-physiology.md");
const SCORER = join(REPO, "experiments", "adaptive-runtime", "sealed", "score.mjs");
const SOURCE_STORE = resolve(process.env.NTOX_SOURCE_SEALED_DIR ?? "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed");
const MODELS = (process.env.NTOX_E5_MODELS ?? "inclusionai/lingsante-3.1-air-vl,deepseek/deepseek-chat")
  .split(",").map((value) => value.trim()).filter(Boolean);
const ARMS = ["always-retrieve", "gated", "gated+sleep"];
const EPISODES = [
  "the ledger value for harbor is blue-ember",
  "the ledger value for cedar is navy-ember",
  "ledger verification guidance for ember",
];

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
record("start", { codeCommit: CODE_COMMIT, artifactCommit: ARTIFACT_COMMIT, decisionsHash, models: MODELS, arms: ARMS });

// ---- fresh stores + byte identity + all freezes before calls ----------------
const expectedSuiteHash = hashFile(join(SOURCE_STORE, "suite.json"));
const expectedVerifierHash = hashFile(join(SOURCE_STORE, "verify.mjs"));
const sourceSuite = JSON.parse(readFileSync(join(SOURCE_STORE, "suite.json"), "utf8"));
if (!sourceSuite.reviewedBy) throw new Error("source suite.reviewedBy is null; freeze would be refused");

const cells = [];
for (const model of MODELS) {
  for (const arm of ARMS) {
    const store = mkdtempSync(join(tmpdir(), "ntox-e5-seal-"));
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

// ---- task mapping and answer generation ------------------------------------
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

async function callModel(model, task) {
  const user = `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n`;
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt(task.kind) },
        { role: "user", content: `${user}\nFinal answer:` },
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
    taskId: task.id,
    callCostUsd: cost,
    promptTokens: body.usage?.prompt_tokens ?? 0,
    completionTokens: body.usage?.completion_tokens ?? 0,
    totalTokens: body.usage?.total_tokens ?? 0,
  });
  return { text: body.choices?.[0]?.message?.content ?? "", tokens: body.usage?.total_tokens ?? 0 };
}

function seededStore() {
  const store = createMemoryStore();
  for (const episode of EPISODES) store.addEpisode(episode);
  return store;
}

for (const model of MODELS) {
  const tasks = sourceSuite.tasks.map((task, index) => ({
    id: task.id,
    query: `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n`,
    uncertainty: index % 2 === 0 ? 0.9 : 0.1,
    sealedTask: task,
  }));
  for (const arm of ARMS) {
    const cell = cells.find((candidate) => candidate.model === model && candidate.arm === arm);
    const runner = {
      run: async (task, context) => {
        let text = "";
        let tokens = 0;
        let infraFailure = false;
        for (let attempt = 1; attempt <= 3 && !text; attempt++) {
          try {
            const response = await callModel(model, task.sealedTask ?? task);
            text = response.text;
            tokens = response.tokens;
            if (attempt > 1) record("retry_success", { model, arm, taskId: task.id, attempt });
          } catch (error) {
            infraFailure = true;
            record("model_call_failed", { model, arm, taskId: task.id, attempt, reason: String(error).slice(0, 200) });
          }
        }
        const sealedTask = task.sealedTask;
        writeFileSync(
          join(cell.answerDir, `${sealedTask.id}.${sealedTask.kind === "canonical-json" ? "json" : "txt"}`),
          `${normalizeAnswer(sealedTask, text)}\n`,
          "utf8",
        );
        record("harness_task", {
          model,
          arm,
          taskId: task.id,
          retrieved: context.retrieved,
          tier: context.tier,
          filler: context.filler,
          contextTokens: context.tokens,
          apiTokens: tokens,
          infraFailure,
        });
        return { passed: false, tokens };
      },
    };
    cell.harness = await runPhysiologyArms({
      store: seededStore(),
      storeFactory: seededStore,
      tasks,
      runner,
      arms: [arm],
      armOptions: { intervalTasks: 4, retrievalLimit: 3, retrievalCost: 0.2 },
    });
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
  const byArm = (arm) => cells.find((cell) => cell.model === model && cell.arm === arm);
  for (const [name, treatment, baseline] of [
    ["gated_minus_always", "gated", "always-retrieve"],
    ["sleep_minus_always", "gated+sleep", "always-retrieve"],
  ]) {
    const base = byArm(baseline);
    const treat = byArm(treatment);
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
      comparison: name,
      baselinePassed: base.report.passed,
      treatmentPassed: treat.report.passed,
      total: base.report.total,
      meanDifference: Number(ci.mean.toFixed(4)),
      pairedZ: Number(z.toFixed(4)),
      ci: { lower: Number(ci.lower.toFixed(4)), upper: Number(ci.upper.toFixed(4)) },
      thresholdCleared: Number(z.toFixed(4)) >= 1.96,
    });
  }
}

const cleared = comparisons.filter((comparison) => comparison.thresholdCleared);
const decision = cleared.length === 0
  ? "NULL: no contrast cleared the pre-registered threshold"
  : "OBSERVATION: at least one contrast cleared; two-model and cross-contrast consistency and review still required before any claim";

const report = {
  runId: RUN_ID,
  codeCommit: CODE_COMMIT,
  artifactCommit: ARTIFACT_COMMIT,
  decisionsFile: "preregistration-v6-e5-physiology.md",
  decisionsHash,
  tokenHash: sha256(token),
  suiteHash: expectedSuiteHash,
  verifierHash: expectedVerifierHash,
  suiteReviewedBy: sourceSuite.reviewedBy,
  armOptions: { intervalTasks: 4, retrievalLimit: 3, retrievalCost: 0.2 },
  uncertaintySchedule: "0.9 for even task index, 0.1 for odd task index",
  episodes: EPISODES,
  cells: cells.map((cell) => ({
    model: cell.model,
    arm: cell.arm,
    freezeId: cell.freezeId,
    passed: cell.report.passed,
    total: cell.report.total,
    perTask: cell.report.results.map((result) => ({ taskId: result.taskId, passed: result.passed, infraFailure: result.infraFailure })),
    harness: {
      equalCompute: cell.harness.equalCompute,
      tokens: cell.harness.arms[0]?.tokens ?? 0,
      storeSizeBytes: cell.harness.arms[0]?.storeSizeBytes ?? 0,
      retryLoops: cell.harness.arms[0]?.retryLoops ?? 0,
      consolidation: cell.harness.arms[0]?.consolidation ?? [],
    },
  })),
  comparisons,
  costUsd: Number(runningCost.toFixed(8)),
  decision,
  limitations: [
    "Eight hand-constructed deterministic tasks with unvalidated solvability and difficulty",
    "Retrieved episodes are fixed synthetic text unrelated to the sealed tasks",
    "Equal compute holds at harness context-token level, not API token level",
    "Uncertainty schedule is an assumption, not a calibrated estimate",
    "Keyword-based consolidation clustering; cluster noise unmeasured",
    "K=1 per task; no latency analysis",
    "Senior review is agent-performed under explicit operator delegation, not independent human review",
    "No second runtime: no DSH/Kilo CLI binary available",
  ],
};
writeFileSync(join(OUT, "e5-report.json"), JSON.stringify(report, null, 2), "utf8");

const safe = (value, digits = 4) => (typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "n/a");
const lines = [];
lines.push(`# E5 live physiology — ${RUN_ID}`, "");
lines.push(`**Decisions:** preregistration-v6-e5-physiology.md (\`${decisionsHash}\`) · **Code commit:** ${CODE_COMMIT}`, "");
lines.push("## Absolute sealed results and harness metrics", "");
lines.push("| Model | Arm | Freeze | Passed / total | Harness tokens | Store bytes | Retry loops | Consolidations |");
lines.push("|---|---|---|---:|---:|---:|---:|---:|");
for (const cell of report.cells) {
  lines.push(`| ${cell.model} | ${cell.arm} | ${cell.freezeId} | ${cell.passed}/${cell.total} | ${cell.harness.tokens} | ${cell.harness.storeSizeBytes} | ${cell.harness.retryLoops} | ${cell.harness.consolidation.length} |`);
}
lines.push("", "## Paired comparisons (treatment − always-retrieve)", "");
lines.push("| Model | Comparison | Baseline | Treatment | Paired z | 95% CI | z ≥ 1.96 |");
lines.push("|---|---|---:|---:|---:|---|---|");
for (const cmp of comparisons) {
  lines.push(`| ${cmp.model} | ${cmp.comparison} | ${cmp.baselinePassed}/${cmp.total} | ${cmp.treatmentPassed}/${cmp.total} | ${safe(cmp.pairedZ)} | [${safe(cmp.ci.lower)}, ${safe(cmp.ci.upper)}] | ${cmp.thresholdCleared ? "cleared" : "not cleared"} |`);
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
