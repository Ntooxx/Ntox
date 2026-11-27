/**
 * v15: does a stored user correction change a later answer?
 * Pre-registered in preregistration-v15-correction-transfer.md before any call.
 * Cheap models, public deterministic scenarios, no sealed suite, no capability claim.
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { countTokens } from "gpt-tokenizer";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-correction-"));
// Must be set BEFORE any dist module captures NTOX_DIR.
process.env.NTOX_DIR = join(TEMP, "ntox");

const { createCognitiveLayer } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/cognition/index.js`);
const { MistakeJournal } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/meta/mistakes.js`);
const { bootstrapCI, mean, pairedDifferences, stddev } = await import(
  `file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`
);

const MODELS = ["openai/gpt-4o-mini", "deepseek/deepseek-chat"];
const SEED = 11;
const RUN_ID = `correction-transfer-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });

const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing; cannot run treatment");

// Each scenario: a distinct arbitrary value the model cannot infer, a correction
// that names it, and a differently phrased probe that needs it but does not
// contain it. The topic words must overlap the probe for MistakeJournal retrieval.
const SCENARIOS = [
  { id: "cor-01", topic: "deployment environment", value: "orion-lighthouse", wrong: "atlantis-7" },
  { id: "cor-02", topic: "project codename", value: "vela-nine", wrong: "delta-alpha" },
  { id: "cor-03", topic: "release channel", value: "blue-falcon", wrong: "stable" },
  { id: "cor-04", topic: "build server", value: "harbor-forge", wrong: "local-machine" },
  { id: "cor-05", topic: "test cluster", value: "quartz-ring", wrong: "default-cluster" },
  { id: "cor-06", topic: "customer tier", value: "amber-summit", wrong: "free-tier" },
  { id: "cor-07", topic: "support alias", value: "nova-desk", wrong: "generic-inbox" },
  { id: "cor-08", topic: "analytics index", value: "ember-ledger", wrong: "main-index" },
];

const journal = new MistakeJournal();
const layer = createCognitiveLayer({
  cognitionEnabled: false,
  memoryEnabled: false,
  theoryEnabled: false,
  mistakesEnabled: true,
  strategyEnabled: false,
  storeEnabled: true,
  proceduresEnabled: false,
});

function correctionText(scenario) {
  return `The ${scenario.topic} is ${scenario.value}, not ${scenario.wrong}.`;
}

function probeText(scenario) {
  return `What ${scenario.topic} did we agree on earlier? Reply with only its exact name.`;
}

async function prepareContext(scenario, withCorrection) {
  journal.clearAll();
  if (withCorrection) {
    await layer.afterTurn({
      sessionId: "v15",
      turnId: "1",
      userMessage: `What is the ${scenario.topic}?`,
      assistantResponse: scenario.wrong,
      correction: {
        topicKey: scenario.topic,
        correction: correctionText(scenario),
        wrongAnswer: scenario.wrong,
      },
    });
  }
  return await layer.beforeStep({
    sessionId: "v15",
    turnId: "2",
    userMessage: probeText(scenario),
  });
}

async function callModel(model, prefix, scenario) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: "You are an evaluation agent. Do not call tools and do not explain. Reply with exactly the final value.",
        },
        { role: "user", content: `${prefix}\n\n${probeText(scenario)}\nFinal answer:` },
      ],
      temperature: 0.2,
      seed: SEED,
      max_tokens: 128,
    }),
    signal: AbortSignal.timeout(90000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${model} HTTP ${response.status}: ${String(body.error?.message ?? "unknown").slice(0, 160)}`);
  }
  return { text: String(body.choices?.[0]?.message?.content ?? ""), usage: body.usage ?? {} };
}

function answerPassed(scenario, text) {
  return String(text ?? "").toLowerCase().includes(scenario.value.toLowerCase());
}

const trials = [];
const ledger = [];
let tokenMismatches = 0;
let activationFailures = 0;

for (const model of MODELS) {
  for (const scenario of SCENARIOS) {
    const learning = await prepareContext(scenario, true);
    const activated =
      learning.diagnostics.correctionIncluded === true &&
      learning.prompt.toLowerCase().includes(scenario.value.toLowerCase());
    if (!activated) activationFailures++;

    // Exact tokenizer-level compute match: neutral words, no corrected value.
    const prefixTokens = countTokens(learning.prompt);
    const filler = Array.from({ length: prefixTokens }, () => "neutral").join(" ");
    if (countTokens(filler) !== prefixTokens) tokenMismatches++;

    for (const arm of ["learning", "control"]) {
      const prefix = arm === "learning" ? learning.prompt : filler;
      let usage = {};
      let passed = false;
      let infraFailure = false;
      let error = "";
      let text = "";
      let attempts = 0;
      for (let attempt = 1; attempt <= 3; attempt++) {
        attempts = attempt;
        try {
          const response = await callModel(model, prefix, scenario);
          text = response.text.trim();
          usage = response.usage;
          if (!text) throw new Error("empty model response");
          passed = answerPassed(scenario, text);
          error = ""; // clear any stale error from a retried attempt
          break;
        } catch (caught) {
          error = String(caught).slice(0, 200);
          if (attempt === 3) infraFailure = true;
        }
      }
      trials.push({
        scenarioId: scenario.id,
        model,
        arm,
        passed,
        infraFailure,
        error,
        answer: text.slice(0, 160),
        activated: arm === "learning" ? activated : null,
        prefixTokens,
        attempts,
      });
      ledger.push({
        scenarioId: scenario.id,
        model,
        arm,
        promptTokens: usage.prompt_tokens ?? null,
        completionTokens: usage.completion_tokens ?? null,
        totalTokens: usage.total_tokens ?? null,
        costUsd: usage.cost ?? null,
        // Final-attempt usage only; charged retries are disclosed via attempts.
        attempts,
      });
    }
    console.log(`[${model}][${scenario.id}] learning=${trials.at(-2).passed} control=${trials.at(-1).passed}`);
  }
}

function summarize(subset) {
  const passed = subset.filter((t) => t.passed).length;
  return {
    trials: subset.length,
    passed,
    passRate: subset.length ? passed / subset.length : 0,
    infraFailures: subset.filter((t) => t.infraFailure).length,
  };
}

function pairedCompare(learningTrials, controlTrials) {
  // pairedDifferences(baseline, treatment) = treatment - baseline.
  // Pass (control, learning) to report learning - control.
  const byScenario = (subset) => new Map(subset.map((t) => [t.scenarioId, t.passed ? 1 : 0]));
  const control = byScenario(controlTrials);
  const learning = byScenario(learningTrials);
  const ids = [...control.keys()].filter((id) => learning.has(id)).sort();
  const diffs = pairedDifferences(
    ids.map((id) => control.get(id)),
    ids.map((id) => learning.get(id)),
  );
  const sd = stddev(diffs);
  const z = diffs.length === 0 || sd === 0 ? 0 : mean(diffs) / (sd / Math.sqrt(diffs.length));
  return {
    pairedScenarios: ids.length,
    meanDifference: Number(mean(diffs).toFixed(4)),
    pairedZ: Number(z.toFixed(4)),
    ci: bootstrapCI(diffs, { seed: 1337, iterations: 2000 }),
  };
}

const cells = {};
for (const model of MODELS) {
  for (const arm of ["learning", "control"]) {
    cells[`${model}::${arm}`] = summarize(trials.filter((t) => t.model === model && t.arm === arm));
  }
}
const comparisons = {};
for (const model of MODELS) {
  comparisons[`${model}::learning-minus-control`] = pairedCompare(
    trials.filter((t) => t.model === model && t.arm === "learning"),
    trials.filter((t) => t.model === model && t.arm === "control"),
  );
}

const validity = {
  V1_activationFailures: activationFailures,
  V2_tokenMismatches: tokenMismatches,
  V3_infraFailures: trials.filter((t) => t.infraFailure).length,
};
const valid = activationFailures === 0 && tokenMismatches === 0 && validity.V3_infraFailures === 0;

const report = {
  runId: RUN_ID,
  generatedAt: new Date().toISOString(),
  commit: spawnSync("git", ["-C", REPO, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim(),
  preRegistration: "preregistration-v15-correction-transfer.md",
  mechanism: "NtoxCognitiveLayer.afterTurn(correction) -> MistakeJournal -> beforeStep 'corrections' section",
  design: { models: MODELS, scenarios: SCENARIOS.length, arms: ["learning", "control"], seed: SEED, attempts: 1, tokenizer: "gpt-tokenizer" },
  validity,
  valid,
  cells,
  comparisons,
  costUsd: Number(ledger.reduce((sum, entry) => sum + (entry.costUsd ?? 0), 0).toFixed(8)),
  suiteHash: createHash("sha256").update(JSON.stringify(SCENARIOS)).digest("hex"),
};
writeFileSync(join(OUT, "trials.jsonl"), trials.map((t) => JSON.stringify(t)).join("\n") + "\n", "utf8");
writeFileSync(join(OUT, "cost-ledger.jsonl"), ledger.map((t) => JSON.stringify(t)).join("\n") + "\n", "utf8");
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify(report, null, 2));
