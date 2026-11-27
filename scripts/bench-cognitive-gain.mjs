#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const LM_URL = "http://127.0.0.1:1234/v1/chat/completions";

function requireBuild() {
  const target = join(root, "dist", "evaluation", "cognitive-gain.js");
  if (!existsSync(target)) {
    console.error("Build output missing. Run `npm run build` first.");
    process.exit(1);
  }
  return target;
}

async function loadModules() {
  const [gain, configModule, dispatcher, agentModule, registry] = await Promise.all([
    import(pathToFileURL(join(root, "dist", "evaluation", "cognitive-gain.js")).href),
    import(pathToFileURL(join(root, "dist", "core", "config.js")).href),
    import(pathToFileURL(join(root, "dist", "core", "dispatcher.js")).href),
    import(pathToFileURL(join(root, "dist", "core", "agent.js")).href),
    import(pathToFileURL(join(root, "dist", "tools", "registry.js")).href),
  ]);
  return { gain, configModule, dispatcher, agentModule, registry };
}

async function complete(model, messages, temperature, maxTokens) {
  const started = Date.now();
  const response = await fetch(LM_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens, stream: false }),
  });
  if (!response.ok) throw new Error(`LM Studio ${response.status}: ${(await response.text()).slice(0, 200)}`);
  const payload = await response.json();
  const content = String(payload.choices?.[0]?.message?.content ?? "").trim();
  return { content, usage: payload.usage, durationMs: Date.now() - started };
}

async function runLmArm(cases, model, temperature, maxTokens) {
  const answers = [];
  const systemPrompt = "Rispondi in modo chiaro, corretto e conciso. Non usare strumenti esterni.";
  for (const item of cases) {
    const result = await complete(
      model,
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: item.question },
      ],
      temperature,
      maxTokens,
    );
    answers.push({ caseId: item.id, text: result.content, durationMs: result.durationMs, usage: result.usage });
    console.log(`  [lm] ${item.id} ${(result.durationMs / 1000).toFixed(1)}s`);
  }
  return answers;
}

async function runNtoxArm(cases, config, makeAgent) {
  const answers = [];
  for (const item of cases) {
    const agent = makeAgent();
    let response = "";
    const started = Date.now();
    const callbacks = {
      onToken: (token) => {
        response += token;
      },
      onToolCall: () => {},
      onToolResult: () => {},
      onUsage: () => {},
      onThinking: () => {},
    };
    for await (const _chunk of agent.run(item.question, callbacks)) {
      void _chunk;
    }
    const trace = agent.getLastTrace();
    answers.push({
      caseId: item.id,
      text: response.trim(),
      durationMs: Date.now() - started,
      toolCalls: (trace?.toolCalls?.length ?? 0) + (trace?.searchUsed ? 1 : 0),
    });
    console.log(`  [ntox] ${item.id} ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
  return answers;
}

async function judge(pair, item, judgeModel) {
  const prompt = [
    "You are a strict blind quality judge. Compare two answers to the same question.",
    "Do not identify which system produced them. Score each from 1 (wrong) to 5 (excellent).",
    "Reserve 5 for answers that are fully correct, complete, clear and concise. Most answers should score 2-4.",
    "Reply exactly in this format: A=<1-5>, B=<1-5>",
    "",
    `Question: ${item.question}`,
    `Answer A: ${pair.a}`,
    `Answer B: ${pair.b}`,
  ].join("\n");
  let raw = "";
  let durationMs = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await complete(
      judgeModel,
      [
        { role: "system", content: "Judge answer quality strictly and return only the requested format." },
        { role: "user", content: prompt },
      ],
      0.2,
      1024,
    );
    raw = result.content;
    durationMs += result.durationMs;
    if (parseScore(raw, "a") !== null && parseScore(raw, "b") !== null) break;
  }
  return { raw, durationMs };
}

function parseScore(text, label) {
  const match = new RegExp(`\\b${label}\\s*=\\s*([1-5])`, "i").exec(text);
  return match ? Number(match[1]) : null;
}

async function main() {
  requireBuild();
  const { gain, configModule, dispatcher, agentModule, registry } = await loadModules();
  const config = configModule.loadConfig();
  const model = process.env.NTOX_BENCH_MODEL ?? "gemma4uncensore4b";
  const judgeModel = process.env.NTOX_JUDGE_MODEL ?? model;
  const temperature = Number(process.env.NTOX_BENCH_TEMPERATURE ?? config.temperature ?? 0.7);
  const maxTokens = Number(process.env.NTOX_BENCH_MAX_TOKENS ?? 640);
  const cases = gain.COGNITIVE_CASES;

  const makeAgent = () => {
    const infra = dispatcher.createAgentInfra(config);
    const sessionId = `gain-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const agentConfig = dispatcher.createAgentConfig(infra, config, sessionId, { routingMode: "auto" });
    agentConfig.tools = new registry.ToolRegistry();
    return new agentModule.Agent(agentConfig);
  };

  const rejudge = process.argv.includes("--rejudge");
  const inputArg = process.argv.find((arg) => arg.startsWith("--input="));
  const previous = rejudge && inputArg ? JSON.parse(readFileSync(inputArg.slice("--input=".length), "utf-8")) : null;
  if (rejudge && !previous) throw new Error("--rejudge requires --input=<previous report json>");
  let lmAnswers;
  let ntoxAnswers;
  if (previous) {
    lmAnswers = previous.lmAnswers;
    ntoxAnswers = previous.ntoxAnswers;
  } else {
    console.log(
      `Model=${model}; judge=${judgeModel}; cases=${cases.length}; temp=${temperature}; maxTokens=${maxTokens}`,
    );
    lmAnswers = await runLmArm(cases, model, temperature, maxTokens);
    ntoxAnswers = await runNtoxArm(cases, config, makeAgent);
  }

  const paired = cases.map((item) => ({
    caseId: item.id,
    lm: lmAnswers.find((answer) => answer.caseId === item.id)?.text ?? "",
    ntox: ntoxAnswers.find((answer) => answer.caseId === item.id)?.text ?? "",
  }));
  const blind = gain.buildBlindPairs(paired);
  const caseIndex = new Map(cases.map((item) => [item.id, item]));
  const judgeScores = new Map();
  for (const pair of blind.pairs) {
    const item = caseIndex.get(pair.caseId);
    const result = await judge(pair, item, judgeModel);
    const a = gain.parseBlindScore(result.raw, "a");
    const b = gain.parseBlindScore(result.raw, "b");
    if (a === null || b === null) {
      console.warn(`  [judge] ${pair.caseId} unparsable: ${result.raw.slice(0, 120)}`);
      judgeScores.set(pair.caseId, { a: 3, b: 3 });
    } else {
      judgeScores.set(pair.caseId, { a, b });
    }
    console.log(`  [judge] ${pair.caseId} A=${a} B=${b}`);
  }

  const report = gain.computeCognitiveGain(paired, judgeScores, blind, {
    generatedAt: Date.now(),
    model,
    judgeModel,
    temperature,
    maxTokens,
  });
  const outputDir = join(root, "experiments", "cognitive-gain");
  if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true });
  const stamp = new Date(report.generatedAt).toISOString().slice(0, 10);
  const jsonPath = join(outputDir, `cognitive-gain-${stamp}.json`);
  const mdPath = join(outputDir, `cognitive-gain-${stamp}.md`);
  writeFileSync(jsonPath, JSON.stringify({ ...report, lmAnswers, ntoxAnswers }, null, 2));
  writeFileSync(mdPath, gain.generateCognitiveGainMarkdown(report));
  console.log(gain.generateCognitiveGainMarkdown(report));
  console.log(`Saved: ${jsonPath}`);
  console.log(`Saved: ${mdPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exit(1);
});
