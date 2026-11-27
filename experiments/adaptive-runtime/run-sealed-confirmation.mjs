/**
 * Fresh sealed confirmation for one selected model. Freezes v4 decisions in a
 * fresh store, generates one answer per sealed task, scores once, and logs the
 * API cost of every call to a running ledger.
 */
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-sealed-confirm-"));
process.env.NTOX_DIR = join(TEMP, "ntox");

const { createCognitiveLayer } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/cognition/index.js`);

const MODEL = process.env.NTOX_RUN_MODEL ?? "inclusionai/lingsante-3.1-air-vl";
const STORE = process.env.NTOX_SEALED_DIR;
if (!STORE) throw new Error("NTOX_SEALED_DIR must point to a fresh sealed store");
if (existsSync(join(STORE, "freeze.json"))) throw new Error("sealed store already frozen; use a fresh store");

const RUN_ID = `sealed-lingsante-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
const COST_LOG = join(OUT, "cost-ledger.jsonl");
let runningCost = 0;

function record(event, extra = {}) {
  const entry = { at: new Date().toISOString(), runId: RUN_ID, event, callCostUsd: 0, runningCostUsd: Number(runningCost.toFixed(8)), ...extra };
  appendFileSync(COST_LOG, `${JSON.stringify(entry)}\n`, "utf8");
  console.log(JSON.stringify(entry));
}
record("start", { model: MODEL, store: STORE });

const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing");

const layer = createCognitiveLayer({ cognitionEnabled: true, theoryEnabled: false, memoryEnabled: false, mistakesEnabled: false, strategyEnabled: true, storeEnabled: false });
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

async function callModel(task) {
  const user = `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n`;
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt(task.kind) },
        { role: "user", content: `${cognitiveContext}\n\n${user}\nFinal answer:` },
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
  record("model_call", { taskId: task.id, callCostUsd: cost, runningCostUsd: Number(runningCost.toFixed(8)), tokens: body.usage?.total_tokens ?? 0 });
  return body.choices?.[0]?.message?.content ?? "";
}

const SCORER = join(REPO, "experiments", "adaptive-runtime", "sealed", "score.mjs");
const DECISIONS = join(REPO, "experiments", "adaptive-runtime", "preregistration-v4-lingsante.md");
const token = `seal-${randomUUID()}`;
const env = { ...process.env, NTOX_SEALED_DIR: STORE, NTOX_SEAL_TOKEN: token };
const freeze = spawnSync(process.execPath, [SCORER, "freeze", "--decisions", DECISIONS], { cwd: REPO, env, encoding: "utf8" });
if (freeze.status !== 0) throw new Error(`freeze refused: ${freeze.stderr}`);
const freezeId = JSON.parse(freeze.stdout).id;
record("freeze", { freezeId, decisionsHash: JSON.parse(freeze.stdout).decisionsHash });

const sealed = JSON.parse(readFileSync(join(STORE, "suite.json"), "utf8"));
const answerDir = join(TEMP, "answers");
mkdirSync(answerDir, { recursive: true });
const perTask = [];
for (const task of sealed.tasks) {
  const text = await callModel(task);
  const file = join(answerDir, `${task.id}.${task.kind === "canonical-json" ? "json" : "txt"}`);
  writeFileSync(file, `${normalizeAnswer(task, text)}\n`, "utf8");
  perTask.push({ taskId: task.id, kind: task.kind });
}

const score = spawnSync(process.execPath, [SCORER, "score", "--answers", answerDir, "--run-id", RUN_ID], { cwd: REPO, env, encoding: "utf8" });
if (score.status !== 0) throw new Error(`sealed score refused: ${score.stderr}`);
const report = JSON.parse(score.stdout);
record("score", { freezeId, passed: report.passed, total: report.total, runningCostUsd: Number(runningCost.toFixed(8)) });

writeFileSync(
  join(OUT, "confirmation-report.json"),
  JSON.stringify({ ...report, runId: RUN_ID, model: MODEL, selectedArm: "cognitive", tokenHash: createHash("sha256").update(token).digest("hex"), totalCostUsd: Number(runningCost.toFixed(8)), perTask }, null, 2),
  "utf8",
);
console.log(JSON.stringify({ runId: RUN_ID, out: OUT, passed: report.passed, total: report.total, totalCostUsd: Number(runningCost.toFixed(8)) }, null, 2));
