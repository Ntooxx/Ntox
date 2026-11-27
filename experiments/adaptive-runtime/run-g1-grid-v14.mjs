/**
 * G1 live 2x2 model x runtime grid, corrected answer channel and store isolation.
 * Pre-registered in preregistration-v14-g1-grid-corrected.md before any live call.
 * Public suite only; no sealed access; no capability claim. v13 runs are invalid/unscored.
 *
 * Modes:
 *   NTOX_G1_PREFLIGHT=1  one task per model on DSH, no scoring, prints wiring evidence
 *   default              full 2x2 grid with paired statistics and cost ledger
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PREFLIGHT = process.env.NTOX_G1_PREFLIGHT === "1";
const MODELS = ["openai/gpt-4o-mini", "deepseek/deepseek-chat"];
const SEED = 11;
const DSH_CLI = "C:/Users/anton/AppData/Local/Temp/opencode/dsh-availability-check/node_modules/@deepseek-ai/dsh/lib/bin.js";
const VERIFIER = "C:/Users/anton/AppData/Local/Temp/opencode/adaptive-runtime-sealed/verify.mjs";
const SUITE = join(REPO, "experiments", "adaptive-runtime", "selection", "suite.json");
const DSH_VERSION = "0.2.2-rc.5";

if (!existsSync(DSH_CLI)) throw new Error(`DSH CLI missing: ${DSH_CLI}`);
const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing; cannot run treatment");

const RUN_ID = `g1-grid-v14-${new Date().toISOString().replace(/[:.]/g, "-")}${PREFLIGHT ? "-preflight" : ""}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
const TEMP = mkdtempSync(join(tmpdir(), "ntox-g1-v14-"));
mkdirSync(OUT, { recursive: true });
// Isolation must be in place BEFORE any cognition module captures NTOX_DIR.
process.env.NTOX_DIR = join(TEMP, "native-ntox");
const suite = JSON.parse(readFileSync(SUITE, "utf8"));
const suiteHash = createHash("sha256").update(readFileSync(SUITE)).digest("hex");
const commit = spawnSync("git", ["-C", REPO, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();

const { bootstrapCI, mean, pairedDifferences, stddev } = await import(
  `file:///${REPO.replace(/\\/g, "/")}/dist/evaluation/stats.js`
);
const { createCognitiveLayer } = await import(`file:///${REPO.replace(/\\/g, "/")}/dist/cognition/index.js`);

// Native arm uses the same default cognitive layer options as the DSH plugin.
const layer = createCognitiveLayer();
const cognitiveContext = (await layer.beforeStep({
  sessionId: "g1",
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

function verify(task, answer) {
  const dir = mkdtempSync(join(TEMP, "verify-"));
  const path = join(dir, task.kind === "canonical-json" ? "answer.json" : "answer.txt");
  writeFileSync(path, `${answer}\n`, "utf8");
  const result = spawnSync(process.execPath, [VERIFIER, "--suite", SUITE, "--task", task.id, "--answer", path], {
    cwd: dir,
    encoding: "utf8",
  });
  return { passed: result.status === 0, verifierCode: result.status };
}

async function callNative(model, user, kind) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt(kind) },
        { role: "user", content: `${cognitiveContext}\n\n${user}\nFinal answer:` },
      ],
      temperature: 0.2,
      seed: SEED,
      max_tokens: 256,
    }),
    signal: AbortSignal.timeout(90000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`native ${model} HTTP ${response.status}: ${String(body.error?.message ?? "unknown").slice(0, 160)}`);
  return { text: body.choices?.[0]?.message?.content ?? "", usage: body.usage ?? {} };
}

const dshWrapper = join(TEMP, "dsh-cli.mjs");
const binSource = readFileSync(DSH_CLI, "utf8");
writeFileSync(
  dshWrapper,
  binSource.includes("export { runCli }")
    ? `import { runCli } from ${JSON.stringify(pathToFileURL(DSH_CLI).href)};\nawait runCli();\n`
    : `await import(${JSON.stringify(pathToFileURL(DSH_CLI).href)});\n`,
);
const pluginUrl = pathToFileURL(join(REPO, "integrations", "deepseek-harness", "dist", "index.js")).href;

function prepareDshHome(name, model) {
  const home = join(TEMP, name, ".dsh");
  const profileDir = join(home, "profiles", "headless");
  mkdirSync(profileDir, { recursive: true });
  writeFileSync(
    join(home, "settings.yaml"),
    `llm-pi-ai:\n  providers:\n    openrouter-g1:\n      apiKeyEnv: NTOX_G1_KEY\n      api: openai-completions\n      baseURL: https://openrouter.ai/api/v1\n      models:\n        - id: ${model}\n          contextWindow: 163840\n          maxTokens: 256\n`,
  );
  writeFileSync(
    join(profileDir, "cordis.patch.yml"),
    `- id: agent-default-model\n  config:\n    provider: openrouter-g1\n    model: ${model}\n\n- insert:\n    - id: ntox-cognition\n      name: ${pluginUrl}\n      config:\n        cognitionEnabled: true\n        memoryEnabled: true\n        theoryEnabled: true\n        mistakesEnabled: true\n        strategyEnabled: true\n        storeEnabled: true\n`,
  );
  return home;
}

function callDsh(model, task, index) {
  const user = `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n\n${systemPrompt(task.kind)} Reply with exactly the final answer.`;
  const slug = `${model.replace(/[^a-z0-9]/gi, "-")}-${task.id}`;
  let lastError = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    // Fresh home and workspace per attempt: a failed run must not leak state into a retry.
    const home = prepareDshHome(`dsh-${slug}-${index}-${attempt}`, model);
    const workspace = join(TEMP, `ws-${slug}-${index}-${attempt}`);
    mkdirSync(workspace, { recursive: true });
    const result = spawnSync(process.execPath, [dshWrapper, "--profile", "headless", user], {
      cwd: workspace,
      encoding: "utf8",
      timeout: 120000,
      env: {
        ...process.env,
        NTOX_G1_KEY: apiKey,
        DSH_HOME: home,
        NTOX_DIR: join(home, "ntox"),
      },
    });
    const raw = String(result.stdout ?? "").trim();
    const artifactName = task.kind === "canonical-json" ? "answer.json" : "answer.txt";
    const artifactPath = join(workspace, artifactName);
    const hasArtifact = existsSync(artifactPath);
    const artifact = hasArtifact ? readFileSync(artifactPath, "utf8") : "";
    writeFileSync(join(OUT, `dsh-raw-${slug}.txt`), `${raw}\n---ARTIFACT---\n${artifact}`, "utf8");
    if (result.status === 0 && (artifact || raw)) {
      return {
        text: artifact || raw,
        raw,
        answerSource: hasArtifact ? artifactName : "stdout-fallback",
        attempts: attempt,
      };
    }
    lastError = `dsh ${model} ${task.id} attempt ${attempt} exited ${result.status}: ${String(result.stderr || result.stdout).slice(-400)}`;
  }
  return { text: "", raw: "", error: lastError, attempts: 3 };
}

const ledger = [];
const trials = [];
const preflight = [];

for (const model of MODELS) {
  const pf = callDsh(model, suite.tasks[0], `preflight-${model.replace(/[^a-z0-9]/gi, "-")}`);
  const answer = normalizeAnswer(suite.tasks[0], pf.text);
  preflight.push({ model, taskId: suite.tasks[0].id, rawTail: pf.text.slice(0, 300), answer: answer.slice(0, 300), nonEmpty: pf.text.length > 0, answerSource: pf.answerSource ?? "unknown", attempts: pf.attempts ?? 1 });
  if (!pf.text) {
    writeFileSync(join(OUT, "invalid-report.json"), JSON.stringify({ runId: RUN_ID, reason: "V1/V2 preflight failed: empty DSH answer", preflight }, null, 2), "utf8");
    console.log(JSON.stringify({ runId: RUN_ID, invalid: true, preflight }, null, 2));
    process.exit(1);
  }
}

writeFileSync(join(OUT, "preflight.json"), JSON.stringify({ runId: RUN_ID, commit, dshVersion: DSH_VERSION, preflight }, null, 2), "utf8");
if (PREFLIGHT) {
  console.log(JSON.stringify({ runId: RUN_ID, preflight: true, preflight }, null, 2));
  process.exit(0);
}

let index = 0;
for (const runtime of ["native", "dsh"]) {
  for (const model of MODELS) {
    for (const task of suite.tasks) {
      const user = `${task.prompt}\n\nInput:\n${JSON.stringify(task.input)}\n`;
      let result;
      let usage = {};
      try {
        if (runtime === "native") {
          const response = await callNative(model, user, task.kind);
          result = { text: response.text };
          usage = response.usage;
        } else {
          result = callDsh(model, task, index++);
          if (result.error) throw new Error(result.error);
        }
        const answer = normalizeAnswer(task, result.text);
        const checked = verify(task, answer);
        trials.push({
          taskId: task.id,
          model,
          runtime,
          passed: checked.passed,
          verifierCode: checked.verifierCode,
          infraFailure: false,
          answer: answer.slice(0, 200),
          answerSource: runtime === "native" ? "model-text" : (result.answerSource ?? "unknown"),
          attempts: result.attempts ?? 1,
        });
      } catch (error) {
        trials.push({
          taskId: task.id,
          model,
          runtime,
          passed: false,
          verifierCode: null,
          infraFailure: true,
          error: String(error).slice(0, 240),
        });
      }
      ledger.push({
        taskId: task.id,
        model,
        runtime,
        promptTokens: usage.prompt_tokens ?? null,
        completionTokens: usage.completion_tokens ?? null,
        totalTokens: usage.total_tokens ?? null,
        costUsd: usage.cost ?? null,
      });
    }
    console.log(`[${runtime}][${model}] ${trials.filter((t) => t.runtime === runtime && t.model === model && t.passed).length}/8`);
  }
}

function summarize(subset) {
  return {
    trials: subset.length,
    passed: subset.filter((t) => t.passed).length,
    passRate: subset.length ? subset.filter((t) => t.passed).length / subset.length : 0,
    infraFailures: subset.filter((t) => t.infraFailure).length,
  };
}

/**
 * pairedDifferences(baseline, treatment) returns treatment - baseline.
 * Therefore pairedCompare(FIRST, SECOND) yields SECOND - FIRST. To report a
 * "native - dsh" comparison, callers must pass (dshTrials, nativeTrials).
 */
function pairedCompare(aTrials, bTrials) {
  const perTask = (subset) => {
    const map = new Map();
    for (const t of subset) map.set(t.taskId, t.passed ? 1 : 0);
    return map;
  };
  const a = perTask(aTrials);
  const b = perTask(bTrials);
  const ids = [...a.keys()].filter((id) => b.has(id)).sort();
  const diffs = pairedDifferences(ids.map((id) => a.get(id)), ids.map((id) => b.get(id)));
  const sd = stddev(diffs);
  const z = diffs.length === 0 || sd === 0 ? 0 : mean(diffs) / (sd / Math.sqrt(diffs.length));
  return {
    pairedTasks: ids.length,
    meanDifference: Number(mean(diffs).toFixed(4)),
    pairedZ: Number(z.toFixed(4)),
    ci: bootstrapCI(diffs, { seed: 1337, iterations: 2000 }),
  };
}

const cells = {};
for (const runtime of ["native", "dsh"]) {
  for (const model of MODELS) {
    cells[`${runtime}::${model}`] = summarize(trials.filter((t) => t.runtime === runtime && t.model === model));
  }
}
const comparisons = {};
for (const model of MODELS) {
  // pairedCompare(a, b) computes b - a; pass (dsh, native) for native - dsh.
  comparisons[`${model}::native-minus-dsh`] = pairedCompare(
    trials.filter((t) => t.model === model && t.runtime === "dsh"),
    trials.filter((t) => t.model === model && t.runtime === "native"),
  );
}

const report = {
  runId: RUN_ID,
  generatedAt: new Date().toISOString(),
  commit,
  preRegistration: "preregistration-v14-g1-grid-corrected.md",
  dshVersion: DSH_VERSION,
  suite: "selection/suite.json",
  suiteHash,
  design: { models: MODELS, runtimes: ["native", "dsh"], tasks: suite.tasks.length, seed: SEED, attempts: 1 },
  cells,
  comparisons,
  infraFailures: trials.filter((t) => t.infraFailure).length,
  allTrials: trials.length,
  costNote: "native usage is provider-reported; DSH-side token/cost reporting is not exposed by the headless CLI in this run, so DSH cost is NOT claimed. No aggregate USD total is asserted.",
};
writeFileSync(join(OUT, "trials.jsonl"), trials.map((t) => JSON.stringify(t)).join("\n") + "\n", "utf8");
writeFileSync(join(OUT, "cost-ledger.jsonl"), ledger.map((t) => JSON.stringify(t)).join("\n") + "\n", "utf8");
writeFileSync(join(OUT, "g1-report.json"), JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify(report, null, 2));
