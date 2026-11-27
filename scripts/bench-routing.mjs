#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const parsed = { _: [] };
  for (const token of argv) {
    if (!token.startsWith("--")) {
      parsed._.push(token);
      continue;
    }
    const [key, value] = token.replace(/^--/, "").split("=");
    parsed[key] = value === undefined ? true : value;
  }
  return parsed;
}

function requireBuild() {
  const target = join(root, "dist", "evaluation", "routing-study.js");
  if (!existsSync(target)) {
    console.error("Build output missing. Run `npm run build` first.");
    process.exit(1);
  }
  return target;
}

async function loadModules() {
  const [study, routing, configModule, dispatcher, agentModule, registry] = await Promise.all([
    import(pathToFileURL(join(root, "dist", "evaluation", "routing-study.js")).href),
    import(pathToFileURL(join(root, "dist", "evaluation", "routing.js")).href),
    import(pathToFileURL(join(root, "dist", "core", "config.js")).href),
    import(pathToFileURL(join(root, "dist", "core", "dispatcher.js")).href),
    import(pathToFileURL(join(root, "dist", "core", "agent.js")).href),
    import(pathToFileURL(join(root, "dist", "tools", "registry.js")).href),
  ]);
  return { study, routing, configModule, dispatcher, agentModule, registry };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  requireBuild();
  const { study, routing, configModule, dispatcher, agentModule, registry } = await loadModules();
  const config = configModule.loadConfig();
  if (args.model) config.model = args.model;
  const repetitions = Number(args.reps ?? 3);
  const arms = (args.arms ? String(args.arms).split(",") : ["legacy", "auto", "direct"]).filter((arm) =>
    routing.isRoutingMode(arm),
  );
  if (arms.length === 0) throw new Error("No valid routing arms selected");

  const buildAgent = (arm) => {
    const infra = dispatcher.createAgentInfra(config);
    const sessionId = `routing-${arm}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const agentConfig = dispatcher.createAgentConfig(infra, config, sessionId, { routingMode: arm });
    agentConfig.tools = new registry.ToolRegistry();
    return new agentModule.Agent(agentConfig);
  };

  const runner = async ({ routingCase, arm }) => {
    const agent = buildAgent(arm);
    let response = "";
    let inputTokens = 0;
    let outputTokens = 0;
    let modelCalls = 0;
    const started = Date.now();
    const callbacks = {
      onToken: (token) => {
        response += token;
      },
      onToolCall: () => {},
      onToolResult: () => {},
      onUsage: (usage) => {
        inputTokens += usage.inputTokens || 0;
        outputTokens += usage.outputTokens || 0;
        modelCalls += 1;
      },
      onThinking: () => {},
    };
    for await (const _chunk of agent.run(routingCase.input, callbacks)) {
      void _chunk;
    }
    const trace = agent.getLastTrace();
    const toolCalls = (trace?.toolCalls?.length ?? 0) + (trace?.searchUsed ? 1 : 0);
    const systemPrompt =
      arm === "direct" ? (config.directSystemPrompt ?? routing.DEFAULT_DIRECT_SYSTEM_PROMPT) : config.systemPrompt;
    return {
      response,
      systemPrompt,
      inputTokens,
      outputTokens,
      modelCalls,
      toolCalls,
      durationMs: Date.now() - started,
      temperature: config.temperature,
      maxTokens: config.maxTokens,
    };
  };

  const report = await study.runRoutingStudy({
    arms,
    repetitions,
    runner,
    onProgress: (message) => console.log(`  ${message}`),
  });
  const outputDir = join(root, "experiments", "routing");
  if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true });
  const { jsonPath, mdPath } = study.saveRoutingStudyReport(report, outputDir);
  console.log(study.generateRoutingStudyMarkdown(report));
  console.log(`Saved: ${jsonPath}`);
  console.log(`Saved: ${mdPath}`);

  if (args.json) writeFileSync(args.json, JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exit(1);
});
