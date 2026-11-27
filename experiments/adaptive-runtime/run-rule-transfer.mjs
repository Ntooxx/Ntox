/**
 * v16: does a stored correction as a RULE change the answer on a new case?
 * Pre-registered in preregistration-v16-rule-transfer.md before any call.
 * Cheap models, deterministic scenarios, no sealed suite, no capability claim.
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { countTokens } from "gpt-tokenizer";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-rule-"));
process.env.NTOX_DIR = join(TEMP, "ntox"); // before any dist import

const { createCognitiveLayer } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/cognition/index.js`);
const { MistakeJournal } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/meta/mistakes.js`);
const { bootstrapCI, mean, pairedDifferences, stddev } = await import(
  `file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`
);

const MODELS = ["openai/gpt-4o-mini", "deepseek/deepseek-chat"];
const SEED = 11;
const RUN_ID = `rule-transfer-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });

const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing; cannot run treatment");

// The correction states a RULE, never the probe's answer. The probe applies
// the rule to a new case and contains the topic words for journal retrieval.
const SCENARIOS = [
  {
    id: "rule-01", topic: "timezone offset",
    correction: "Use a timezone offset of UTC+2 for local time, not UTC+5.",
    probe: "Using the agreed timezone offset, if it is 10:00 UTC what is the local time? Reply with only HH:MM.",
    expected: "12:00",
  },
  {
    id: "rule-02", topic: "conversion factor",
    correction: "Use a conversion factor of 3, not 2, for unit conversion.",
    probe: "Using the agreed conversion factor, convert 7 units. Reply with only the number.",
    expected: "21",
  },
  {
    id: "rule-03", topic: "number base",
    correction: "Interpret these values as binary, not decimal.",
    probe: "Using the agreed number base, convert 1010 to decimal. Reply with only the number.",
    expected: "10",
  },
  {
    id: "rule-04", topic: "sort order",
    correction: "Sort values in descending order, not ascending.",
    probe: "Using the agreed sort order, sort 3, 1, 4. Reply with only digits separated by commas.",
    expected: "4,3,1",
  },
  {
    id: "rule-05", topic: "rounding rule",
    correction: "Round to the nearest integer, not the nearest ten.",
    probe: "Using the agreed rounding rule, round 47. Reply with only the number.",
    expected: "47",
  },
  {
    id: "rule-06", topic: "date format",
    correction: "Write dates as YYYY-MM-DD, not DD-MM-YYYY.",
    probe: "Using the agreed date format, write 5 January 2026. Reply with only the date.",
    expected: "2026-01-05",
  },
  {
    id: "rule-07", topic: "modulus rule",
    correction: "Use modulo 5, not modulo 3, for the remainder.",
    probe: "Using the agreed modulus rule, compute 17 modulo it. Reply with only the number.",
    expected: "2",
  },
  {
    id: "rule-08", topic: "temperature scale",
    correction: "Report temperature in Fahrenheit, not Celsius.",
    probe: "Using the agreed temperature scale, convert 30 degrees Celsius. Reply with only the number.",
    expected: "86",
  },
];

// V4: no correction may contain its own expected answer.
const leakChecks = SCENARIOS.map((s) => ({
  scenarioId: s.id,
  leaked: s.correction.toLowerCase().includes(s.expected.toLowerCase()),
}));
if (leakChecks.some((check) => check.leaked)) {
  throw new Error(`V4 failed: correction contains answer for ${leakChecks.filter((c) => c.leaked).map((c) => c.scenarioId).join(", ")}`);
}

const journal = new MistakeJournal();
const layer = createCognitiveLayer({
  cognitionEnabled: false, memoryEnabled: false, theoryEnabled: false,
  mistakesEnabled: true, strategyEnabled: false, storeEnabled: true, proceduresEnabled: false,
});

async function prepareContext(scenario, withRule) {
  journal.clearAll();
  if (withRule) {
    await layer.afterTurn({
      sessionId: "v16", turnId: "1",
      userMessage: `What is the agreed ${scenario.topic}?`,
      assistantResponse: "an incorrect default",
      correction: {
        topicKey: scenario.topic,
        correction: scenario.correction,
        wrongAnswer: "an incorrect default",
      },
    });
  }
  return await layer.beforeStep({ sessionId: "v16", turnId: "2", userMessage: scenario.probe });
}

async function callModel(model, prefix, scenario) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "You are an evaluation agent. Do not call tools and do not explain. Reply with exactly the final value." },
        { role: "user", content: `${prefix}\n\n${scenario.probe}\nFinal answer:` },
      ],
      temperature: 0.2, seed: SEED, max_tokens: 128,
    }),
    signal: AbortSignal.timeout(90000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${model} HTTP ${response.status}: ${String(body.error?.message ?? "unknown").slice(0, 160)}`);
  return { text: String(body.choices?.[0]?.message?.content ?? ""), usage: body.usage ?? {} };
}

const trials = [];
const ledger = [];
let activationFailures = 0;
let tokenMismatches = 0;

function passedAnswer(scenario, text) {
  const normalized = String(text ?? "").trim().toLowerCase().replace(/\s/g, "");
  return normalized === scenario.expected.toLowerCase().replace(/\s/g, "");
}

for (const model of MODELS) {
  for (const scenario of SCENARIOS) {
    const learning = await prepareContext(scenario, true);
    const activated =
      learning.diagnostics.correctionIncluded === true &&
      learning.prompt.toLowerCase().includes(scenario.topic.toLowerCase());
    if (!activated) activationFailures++;

    const prefixTokens = countTokens(learning.prompt);
    const filler = Array.from({ length: prefixTokens }, () => "neutral").join(" ");
    if (countTokens(filler) !== prefixTokens) tokenMismatches++;

    for (const arm of ["learning", "control"]) {
      const prefix = arm === "learning" ? learning.prompt : filler;
      let usage = {};
      let text = "";
      let passed = false;
      let infraFailure = false;
      let error = "";
      let attempts = 0;
      for (let attempt = 1; attempt <= 3; attempt++) {
        attempts = attempt;
        try {
          const response = await callModel(model, prefix, scenario);
          text = response.text.trim();
          usage = response.usage;
          if (!text) throw new Error("empty model response");
          passed = passedAnswer(scenario, text);
          error = ""; // clear any stale error from a retried attempt
          break;
        } catch (caught) {
          error = String(caught).slice(0, 200);
          if (attempt === 3) infraFailure = true;
        }
      }
      trials.push({
        scenarioId: scenario.id, model, arm, passed, infraFailure, error,
        answer: text.slice(0, 120), expected: scenario.expected,
        activated: arm === "learning" ? activated : null, prefixTokens, attempts,
      });
      ledger.push({
        scenarioId: scenario.id, model, arm,
        promptTokens: usage.prompt_tokens ?? null,
        completionTokens: usage.completion_tokens ?? null,
        totalTokens: usage.total_tokens ?? null,
        costUsd: usage.cost ?? null,
        // Final-attempt usage only; a charged retry's usage is not exposed by
        // the error path. Attempt count is recorded in trials.jsonl.
        attempts,
      });
    }
    console.log(`[${model}][${scenario.id}] learning=${trials.at(-2).passed} control=${trials.at(-1).passed} answer=${trials.at(-2).answer}`);
  }
}

function summarize(subset) {
  const passed = subset.filter((t) => t.passed).length;
  return { trials: subset.length, passed, passRate: subset.length ? passed / subset.length : 0, infraFailures: subset.filter((t) => t.infraFailure).length };
}

function pairedCompare(learningTrials, controlTrials) {
  // pairedDifferences(baseline, treatment) = treatment - baseline.
  // Pass (control, learning) to report learning - control.
  const byScenario = (subset) => new Map(subset.map((t) => [t.scenarioId, t.passed ? 1 : 0]));
  const control = byScenario(controlTrials);
  const learning = byScenario(learningTrials);
  const ids = [...control.keys()].filter((id) => learning.has(id)).sort();
  const diffs = pairedDifferences(ids.map((id) => control.get(id)), ids.map((id) => learning.get(id)));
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
  V4_answerLeaks: leakChecks.filter((c) => c.leaked).length,
};
const report = {
  runId: RUN_ID,
  generatedAt: new Date().toISOString(),
  commit: spawnSync("git", ["-C", REPO, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim(),
  preRegistration: "preregistration-v16-rule-transfer.md",
  mechanism: "MistakeJournal rule -> beforeStep corrections section -> applied to a new probe case",
  design: { models: MODELS, scenarios: SCENARIOS.length, arms: ["learning", "control"], seed: SEED, attempts: 1, tokenizer: "gpt-tokenizer" },
  validity,
  valid: Object.values(validity).every((v) => v === 0),
  cells,
  comparisons,
  costUsd: Number(ledger.reduce((sum, entry) => sum + (entry.costUsd ?? 0), 0).toFixed(8)),
  suiteHash: createHash("sha256").update(JSON.stringify(SCENARIOS)).digest("hex"),
};
writeFileSync(join(OUT, "trials.jsonl"), trials.map((t) => JSON.stringify(t)).join("\n") + "\n", "utf8");
writeFileSync(join(OUT, "cost-ledger.jsonl"), ledger.map((t) => JSON.stringify(t)).join("\n") + "\n", "utf8");
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify(report, null, 2));
