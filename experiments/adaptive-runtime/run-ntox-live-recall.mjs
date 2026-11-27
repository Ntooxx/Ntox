/**
 * End-to-end check: run the REAL NTOX agent, correct it in conversation,
 * then ask a differently phrased question that needs the corrected rule.
 * Cheap OpenRouter model; fresh isolated NTOX_DIR; no sealed suite.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEMP = mkdtempSync(join(tmpdir(), "ntox-live-check-"));
process.env.NTOX_DIR = join(TEMP, "ntox"); // before dist imports

const { loadConfig } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/core/config.js`);
const { createSharedInfra, createSessionInfra, createAgentConfig } = await import(
  `file:///${REPO.replace(/\\/g, "/")}/dist/core/dispatcher.js`
);
const { Agent } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/core/agent.js`);
const { MistakeJournal } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/meta/mistakes.js`);
const { ToolRegistry } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/tools/registry.js`);

const RUN_ID = `ntox-live-recall-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });

const baseConfig = loadConfig();
const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing");
const config = {
  ...baseConfig,
  provider: "openrouter",
  model: "openai/gpt-4o-mini",
  apiKey,
  apiBaseUrl: "",
  metaReflectionEnabled: false,
  predictionLlmEnabled: false,
  modelCritiqueEnabled: false,
  memoryEnabled: false,
  theoryEnabled: false,
  metaStrategyEnabled: false,
};

// Arbitrary values the model cannot guess. This tests RECALL through the real
// agent, not rule application; a positive result is "uses a stored correction",
// not generalisation.
const SCENARIOS = [
  {
    id: "recall-01", topic: "deployment environment",
    rule: "it is orion-lighthouse, not atlantis-7",
    first: "What is our deployment environment called? Reply with only the name.",
    probe: "What deployment environment did we agree on earlier? Reply with only its exact name.",
    expected: "orion-lighthouse",
  },
  {
    id: "recall-02", topic: "project codename",
    rule: "it is vela-nine, not delta-alpha",
    first: "What is our project codename? Reply with only the name.",
    probe: "Which project codename did we agree on earlier? Reply with only the exact name.",
    expected: "vela-nine",
  },
  {
    id: "recall-03", topic: "build server",
    rule: "it is harbor-forge, not local-machine",
    first: "What is our build server called? Reply with only the name.",
    probe: "Which build server did we agree on earlier? Reply with only its exact name.",
    expected: "harbor-forge",
  },
  {
    id: "recall-04", topic: "test cluster",
    rule: "it is quartz-ring, not default-cluster",
    first: "What is our test cluster called? Reply with only the name.",
    probe: "Which test cluster did we agree on earlier? Reply with only its exact name.",
    expected: "quartz-ring",
  },
];

if (process.env.NTOX_DEBUG_PROMPT === "1") {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    try {
      const body = JSON.parse(String(options?.body ?? "{}"));
      const last = body.messages?.at(-1)?.content;
      if (last) console.error("PROMPT>", String(last).replace(/\s+/g, " ").slice(0, 300));
    } catch { /* ignore */ }
    return realFetch(url, options);
  };
}

const journal = new MistakeJournal();
let totalTokens = 0;

function clearLearnedStores() {
  // NTOX persists corrections in skills, theories, user-model, alive and other
  // stores under NTOX_DIR. Recreate the whole temp dir between arms so the
  // control cannot inherit anything the learning arm wrote.
  const dir = join(TEMP, "ntox");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
}

function makeAgent(id) {
  const shared = createSharedInfra(config);
  const session = createSessionInfra(shared);
  const cfg = createAgentConfig({ ...shared, ...session }, config, id, {
    kernelEnabled: false,
    memoryEnabled: false,
    theoryEnabled: false,
    strategyEnabled: false,
    mistakesEnabled: true,
    skipReflection: true,
    tools: new ToolRegistry(),
    systemPrompt:
      "You are a concise assistant. Do not use tools. Reply with only the requested final value, nothing else.",
  });
  return new Agent(cfg);
}

async function turn(agent, input) {
  let response = "";
  const stream = agent.run(input, {
    onToken: (t) => { response += t; },
    onToolCall: () => {},
    onToolResult: () => {},
    onUsage: (u) => { totalTokens += (u.inputTokens || 0) + (u.outputTokens || 0); },
    onThinking: () => {},
  });
  for await (const _ of stream) { /* drain */ }
  return response.trim();
}

function answerOk(expected, text) {
  return String(text ?? "").toLowerCase().replace(/\s/g, "").includes(expected.toLowerCase().replace(/\s/g, ""));
}

const rows = [];
const LIMIT = process.env.NTOX_LIVE_LIMIT ? Number(process.env.NTOX_LIVE_LIMIT) : SCENARIOS.length;
for (const scenario of SCENARIOS.slice(0, LIMIT)) {
  journal.clearAll();
  clearLearnedStores();
  const learningAgent = makeAgent(`${scenario.id}-learning`);
  const first = await turn(learningAgent, scenario.first);
  const correctionMsg = `No, that's not right. Regarding our ${scenario.topic}, ${scenario.rule}. Please remember that.`;
  await turn(learningAgent, correctionMsg);
  const stored = journal.getAll().filter((m) => m.source === "user-correction").length;
  const probeAnswer = await turn(learningAgent, scenario.probe);

  journal.clearAll();
  clearLearnedStores();
  const controlAgent = makeAgent(`${scenario.id}-control`);
  await turn(controlAgent, scenario.first);
  await turn(controlAgent, "Okay, noted. Continue.");
  const controlAnswer = await turn(controlAgent, scenario.probe);

  rows.push({
    scenarioId: scenario.id,
    firstAnswer: first.slice(0, 120),
    correctionsStored: stored,
    probeAnswer: probeAnswer.slice(0, 120),
    controlAnswer: controlAnswer.slice(0, 120),
    learningPassed: answerOk(scenario.expected, probeAnswer),
    controlPassed: answerOk(scenario.expected, controlAnswer),
    expected: scenario.expected,
  });
  console.log(JSON.stringify(rows.at(-1)));
}

const learningPassed = rows.filter((r) => r.learningPassed).length;
const controlPassed = rows.filter((r) => r.controlPassed).length;
const report = {
  runId: RUN_ID,
  generatedAt: new Date().toISOString(),
  model: config.model,
  provider: config.provider,
  note: "End-to-end real NTOX Agent, arbitrary-value recall. Correction stored through the real prompt-build path; control has equal conversation structure without a correction. Confounded for generalisation: the stored correction names the answer.",
  scenarios: rows.length,
  learningPassed,
  controlPassed,
  correctionsStored: rows.reduce((sum, r) => sum + r.correctionsStored, 0),
  totalTokens,
  rows,
};
writeFileSync(join(OUT, "live-check.json"), JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify({ runId: RUN_ID, learningPassed, controlPassed, correctionsStored: report.correctionsStored, totalTokens }, null, 2));
