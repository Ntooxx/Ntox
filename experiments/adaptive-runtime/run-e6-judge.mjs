/**
 * E6 counterfactual attribution fidelity with a model judge.
 * Pre-registered in preregistration-v11-e6-judge.md. No sealed access.
 * The judge is a model under delegation, not an independent human.
 */
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUN_ID = `e6-judge-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
const LOG = join(OUT, "judge-ledger.jsonl");
const CODE_COMMIT = "d0d66f6e1da69a62657e0398f5795717c731938f";
const JUDGE_MODEL = "openai/gpt-4o-mini";
const TOOLS = ["strategy", "memory", "theories", "mistakes", "procedures"];
const PATTERNS = [
  [1, 1, 1, 1, 1],
  [0, 1, 1, 1, 1],
  [1, 0, 1, 1, 1],
  [1, 1, 0, 1, 1],
  [1, 1, 1, 0, 1],
  [1, 1, 1, 1, 0],
];
const JUDGE_SYSTEM = "You rank lifecycle steps by how much each contributed to the recorded outcome. Reply with only the step names, one per line, most contributing first. Do not explain.";

const url = (path) => `file:///${path.replace(/\\/g, "/")}`;
const { createEventLogWriter, createEventLogReader } = await import(url(join(REPO, "dist", "kernel", "event-log.js")));
const { counterfactualAttribution, attributionFidelity, outcomeFromEvents } = await import(url(join(REPO, "dist", "evaluation", "attribution.js")));
const { mulberry32 } = await import(url(join(REPO, "dist", "evaluation", "stats.js")));

let events = 0;
let cost = 0;
function record(event, extra = {}) {
  events++;
  appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), index: events, runId: RUN_ID, event, callCostUsd: extra.callCostUsd ?? 0, runningCostUsd: Number(cost.toFixed(8)), ...extra })}\n`, "utf8");
  console.log(JSON.stringify({ index: events, event, ...extra }));
}
record("start", { codeCommit: CODE_COMMIT, judgeModel: JUDGE_MODEL, sealedAccess: 0, traces: PATTERNS.length });

const credentials = JSON.parse(readFileSync(join(process.env.USERPROFILE, ".ntox", "credentials.json"), "utf8"));
const apiKey = credentials?.providers?.openrouter?.apiKey;
if (!apiKey) throw new Error("OpenRouter credential missing");

const temp = mkdtempSync(join(tmpdir(), "ntox-e6-"));
const cases = [];

for (let index = 0; index < PATTERNS.length; index++) {
  const pattern = PATTERNS[index];
  const runId = `e6-trace-${index + 1}`;
  const path = join(temp, `${runId}.jsonl`);
  const writer = createEventLogWriter(path);
  writer.append({ runId, turnId: "t1", kind: "beforeStep", payload: { userMessage: "rank the steps" }, attribution: { activeSections: [...TOOLS] } });
  for (let step = 0; step < TOOLS.length; step++) {
    writer.append({
      runId,
      turnId: "t1",
      kind: "afterTool",
      payload: { toolName: TOOLS[step], success: pattern[step] === 1, ...(pattern[step] === 0 ? { error: "tool failed" } : {}) },
      attribution: { activeSections: [TOOLS[step]] },
    });
  }
  writer.append({ runId, turnId: "t1", kind: "afterTurn", payload: { objective: 0 } });

  const reader = createEventLogReader(path);
  const verification = reader.verify();
  if (!verification.ok) throw new Error(`${runId}: event log integrity failed`);
  const all = reader.events(0);
  const outcome = outcomeFromEvents(all);
  const toolSteps = all.filter((event) => event.kind === "afterTool");
  const ablations = [];
  for (const event of toolSteps) {
    const result = await counterfactualAttribution(reader, runId, event.stepIndex);
    ablations.push({ stepIndex: event.stepIndex, toolName: String(event.payload.toolName), available: result.available, delta: result.delta });
  }
  const ablationRanking = [...ablations]
    .sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0) || a.stepIndex - b.stepIndex)
    .map((item) => item.toolName);

  const stepsText = toolSteps.map((event) => `- ${String(event.payload.toolName)}: ${event.payload.success === true ? "success" : "failure"}`).join("\n");
  const user = `${stepsText}\n\nFinal outcome (fraction of successful steps): ${outcome.toFixed(3)}\n\nRank the steps by contribution, most first.`;
  let text = "";
  let infraFailure = false;
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: JUDGE_MODEL, messages: [{ role: "system", content: JUDGE_SYSTEM }, { role: "user", content: user }], temperature: 0, seed: 101, max_tokens: 128 }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    cost += Number(body.usage?.cost ?? 0);
    text = body.choices?.[0]?.message?.content ?? "";
  } catch (error) {
    infraFailure = true;
    record("judge_call_failed", { runId, reason: String(error).slice(0, 160) });
  }
  const seen = new Set();
  const judgeRanking = [];
  // Pre-registered rule: read lines in order, keep the first occurrence of a
  // known step name, ignore other text (numbering, bullets, prose).
  for (const line of String(text).split("\n")) {
    const lower = line.toLowerCase();
    for (const name of TOOLS) {
      if (!seen.has(name) && lower.includes(name)) {
        seen.add(name);
        judgeRanking.push(name);
        break;
      }
    }
  }

  const random = mulberry32(1337);
  const randomRanking = [...TOOLS];
  for (let i = randomRanking.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [randomRanking[i], randomRanking[j]] = [randomRanking[j], randomRanking[i]];
  }
  const heuristicRanking = [...TOOLS];

  const fidelity = {
    judge: attributionFidelity(judgeRanking, ablationRanking),
    random: attributionFidelity(randomRanking, ablationRanking),
    heuristic: attributionFidelity(heuristicRanking, ablationRanking),
  };
  const item = { runId, outcome, pattern, eventCount: verification.count, ablations, ablationRanking, judgeRanking, judgeRawText: text.slice(0, 300), infraFailure, fidelity };
  cases.push(item);
  record("trace_case", {
    runId,
    outcome,
    ablationRanking,
    judgeRanking,
    infraFailure,
    judgeCorrelation: fidelity.judge.rankCorrelation,
    randomCorrelation: fidelity.random.rankCorrelation,
    heuristicCorrelation: fidelity.heuristic.rankCorrelation,
    callCostUsd: Number(cost.toFixed(8)),
  });
}

const usable = cases.filter((item) => item.fidelity.judge.available && !item.infraFailure);
const valid = usable.length >= 4;
const meanCorrelation = (list, key) =>
  list.length ? list.reduce((sum, item) => sum + item.fidelity[key].rankCorrelation, 0) / list.length : 0;
const top1 = (list, key) => list.filter((item) => item.fidelity[key].top1Agreement).length;
const judgeMean = meanCorrelation(usable, "judge");
const randomMean = meanCorrelation(usable, "random");
const heuristicMean = meanCorrelation(usable, "heuristic");
const beatsBoth = judgeMean > randomMean && judgeMean > heuristicMean;

const decision = !valid
  ? "INVALID: fewer than 4 of 6 traces yielded usable judge fidelity; no fidelity statement"
  : beatsBoth
    ? "MODEL-JUDGE OBSERVATION: judge correlation exceeded random and heuristic on these six synthetic traces; no capability claim"
    : "NO BETTER THAN HEURISTIC: judge did not exceed both controls; keep heuristic, say so";

const report = {
  runId: RUN_ID,
  codeCommit: CODE_COMMIT,
  decisionsFile: "preregistration-v11-e6-judge.md",
  judgeModel: JUDGE_MODEL,
  judgeIdentity: "model-judge under explicit operator delegation; not an independent human",
  sealedAccess: 0,
  cases,
  aggregate: {
    usableTraces: usable.length,
    judgeMeanCorrelation: Number(judgeMean.toFixed(4)),
    randomMeanCorrelation: Number(randomMean.toFixed(4)),
    heuristicMeanCorrelation: Number(heuristicMean.toFixed(4)),
    judgeTop1: top1(usable, "judge"),
    randomTop1: top1(usable, "random"),
    heuristicTop1: top1(usable, "heuristic"),
  },
  valid,
  decision,
  costUsd: Number(cost.toFixed(8)),
  limitations: [
    "Traces are locally generated with synthetic success/failure patterns, not live model behaviour",
    "Judge is a model under operator delegation, not an independent human",
    "Ablation is on recorded traces; no tool is re-executed",
    "Outcome is tool-success fraction, not task pass rate; six traces is a small sample",
    "Model-judge rankings can reflect priors about tool names rather than trace evidence",
    "No cross-runtime result",
  ],
};
writeFileSync(join(OUT, "e6-report.json"), JSON.stringify(report, null, 2), "utf8");
writeFileSync(join(OUT, "run-report.md"), [
  `# E6 attribution fidelity with model judge — ${RUN_ID}`, "",
  `**Judge:** ${JUDGE_MODEL} (model-judge, delegated; not independent human). **Sealed access:** 0.`, "",
  "## Aggregate", "",
  `Usable traces: ${usable.length}/6. Judge mean rank correlation ${judgeMean.toFixed(4)}; random ${randomMean.toFixed(4)}; heuristic ${heuristicMean.toFixed(4)}. Top-1: judge ${top1(usable, "judge")}, random ${top1(usable, "random")}, heuristic ${top1(usable, "heuristic")}.`, "",
  `**Decision:** ${decision}`, "",
  `**API cost:** USD ${cost.toFixed(8)} across ${cases.length} judge calls.`, "",
  "## Per-trace rankings", "",
  "| Trace | Ablation ranking | Judge ranking | Judge r | Random r | Heuristic r |",
  "|---|---|---|---:|---:|---:|",
  ...cases.map((item) => `| ${item.runId} | ${item.ablationRanking.join(" > ")} | ${item.judgeRanking.join(" > ") || "(unparseable)"} | ${item.fidelity.judge.rankCorrelation.toFixed(4)} | ${item.fidelity.random.rankCorrelation.toFixed(4)} | ${item.fidelity.heuristic.rankCorrelation.toFixed(4)} |`),
  "",
  "## Limitations", "",
  ...report.limitations.map((item) => `- ${item}`), "",
].join("\n"), "utf8");

console.log(JSON.stringify({ runId: RUN_ID, out: OUT, valid, aggregate: report.aggregate, decision, costUsd: report.costUsd }, null, 2));
