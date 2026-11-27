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

const RUN_ID = `ntox-live-check-${new Date().toISOString().replace(/[:.]/g, "-")}`;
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

const SCENARIOS = [
  {
    id: "live-01", topic: "timezone offset",
    rule: "our timezone offset is UTC+2, not UTC+5",
    first: "Using our timezone offset, what is 10:00 UTC in local time? Reply with only HH:MM.",
    probe: "Using our agreed timezone offset, what is 14:00 UTC in local time? Reply with only HH:MM.",
    expected: "16:00",
  },
  {
    id: "live-02", topic: "conversion factor",
    rule: "our conversion factor is 3, not 2",
    first: "Using our conversion factor, convert 7 units. Reply with only the number.",
    probe: "Using our agreed conversion factor, convert 9 units. Reply with only the number.",
    expected: "27",
  },
  {
    id: "live-03", topic: "sort order",
    rule: "our sort order is descending, not ascending",
    first: "Using our sort order, sort 3, 1, 4. Reply with only the digits separated by commas.",
    probe: "Using our agreed sort order, sort 2, 8, 5. Reply with only the digits separated by commas.",
    expected: "8,5,2",
  },
  {
    id: "live-04", topic: "date format",
    rule: "our date format is YYYY-MM-DD, not DD-MM-YYYY",
    first: "Using our date format, write 5 January 2026. Reply with only the date.",
    probe: "Using our agreed date format, write 20 March 2027. Reply with only the date.",
    expected: "2027-03-20",
  },
];

const journal = new MistakeJournal();
let totalTokens = 0;

function clearLearnedStores() {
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
for (const scenario of SCENARIOS) {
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
  note: "End-to-end real NTOX Agent. Correction stored through the real prompt-build path; control has equal conversation structure without a correction.",
  scenarios: rows.length,
  learningPassed,
  controlPassed,
  correctionsStored: rows.reduce((sum, r) => sum + r.correctionsStored, 0),
  totalTokens,
  rows,
};
writeFileSync(join(OUT, "live-check.json"), JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify({ runId: RUN_ID, learningPassed, controlPassed, correctionsStored: report.correctionsStored, totalTokens }, null, 2));
