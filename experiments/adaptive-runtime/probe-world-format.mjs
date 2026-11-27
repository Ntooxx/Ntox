/**
 * Pre-treatment capability probe for the E7 world-model output format.
 * Not an experiment: no sealed task, no treatment, no pass-rate outcome.
 * Its only purpose is to name two models able to emit `progress,risk` in v9.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUN_ID = `world-format-probe-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
const LOG = join(OUT, "probe-ledger.jsonl");
const MODELS = [
  "deepseek/deepseek-chat",
  "openai/gpt-4o-mini",
  "tencent/hy4-flash",
  "mistralai/mistral-nemo",
  "nex-agi/nex-n2.6",
  "inclusionai/ling-3.1-flash",
];
const SYSTEM = "Reply with exactly two decimal numbers separated by a comma, nothing else. Format: progress,risk (each between 0 and 1). Example: 0.8,0.2";
const USER = "Procedure: Solve the task directly and output only the final answer.\n\nprogress,risk =";

let cost = 0;
function record(entry) {
  appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), runId: RUN_ID, ...entry })}\n`, "utf8");
  console.log(JSON.stringify(entry));
}

const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing");

function parseEstimate(text) {
  const matches = String(text ?? "").match(/[-+]?\d*\.?\d+/g);
  if (!matches || matches.length < 2) return null;
  const progress = Number(matches[0]);
  const risk = Number(matches[1]);
  if (!Number.isFinite(progress) || !Number.isFinite(risk)) return null;
  return { progress: Math.max(0, Math.min(1, progress)), risk: Math.max(0, Math.min(1, risk)) };
}

const results = [];
for (const model of MODELS) {
  let text = "";
  let emptyRetries = 0;
  let error = "";
  for (let attempt = 1; attempt <= 3 && !text.trim(); attempt++) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: USER }], temperature: 0, seed: 101, max_tokens: 16 }),
        signal: AbortSignal.timeout(60000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.json();
      cost += Number(body.usage?.cost ?? 0);
      text = body.choices?.[0]?.message?.content ?? "";
      if (attempt > 1) emptyRetries++;
    } catch (cause) {
      error = String(cause).slice(0, 160);
    }
  }
  const estimate = parseEstimate(text);
  const outcome = { model, parsed: estimate !== null, estimate, rawText: text.slice(0, 120), emptyRetries, error, costUsd: Number(cost.toFixed(8)) };
  results.push(outcome);
  record("probe_call", outcome);
}

const report = {
  runId: RUN_ID,
  purpose: "Pre-treatment capability check for the E7 world-model output format; no sealed task and no treatment",
  systemPrompt: SYSTEM,
  parseRule: "first two numeric matches in response text, clamped to [0,1]",
  results,
  passing: results.filter((item) => item.parsed).map((item) => item.model),
  totalCostUsd: Number(cost.toFixed(8)),
};
writeFileSync(join(OUT, "probe-report.json"), JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify({ runId: RUN_ID, passing: report.passing, totalCostUsd: report.totalCostUsd }, null, 2));
