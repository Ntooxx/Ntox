/**
 * E3/E8 gate mechanics exercise (pre-registered in preregistration-v10-e3-gate-mechanics.md).
 * Track A: real paired trials, neutral candidate, expect activation rejection.
 * Track B: synthetic credit + temporary genome/signing, verify promotion and rollback mechanics.
 * No API calls, no sealed access, no git operations, no real promotion.
 */
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUN_ID = `e3-gate-mechanics-${new Date().toISOString().replace(/[:.]/g, "-")}`;
const OUT = join(REPO, "experiments", "adaptive-runtime", "results", RUN_ID);
mkdirSync(OUT, { recursive: true });
const LOG = join(OUT, "mechanics-ledger.jsonl");
const CODE_COMMIT = "d78662e21a7acb961c43900ef76ca32103673e13";

const url = (path) => `file:///${path.replace(/\\/g, "/")}`;
const { evaluateCredit } = await import(url(join(REPO, "dist", "evaluation", "credit.js")));
const { runEvolution } = await import(url(join(REPO, "harness", "ntox-harness", "dist", "evolution.js")));
const { rollback } = await import(url(join(REPO, "harness", "ntox-harness", "dist", "genome.js")));

let events = 0;
function record(event, extra = {}) {
  events++;
  appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), index: events, runId: RUN_ID, event, ...extra })}\n`, "utf8");
  console.log(JSON.stringify({ index: events, event, ...extra }));
}
record("start", { codeCommit: CODE_COMMIT, apiCalls: 0, sealedAccess: 0, gitEnabled: false });

// ---- Track A: real paired trials, neutral candidate --------------------------
const SOURCES = [
  {
    name: "v5-paired-sealed",
    path: join(REPO, "experiments", "adaptive-runtime", "results", "paired-sealed-2026-11-27T11-18-23-675Z", "paired-sealed-report.json"),
    baselineArm: "kernel-only",
    treatmentArm: "cognitive",
  },
  {
    name: "v9-e7-valid",
    path: join(REPO, "experiments", "adaptive-runtime", "results", "e7-branching-v9-2026-11-27T12-42-08-962Z", "e9-report.json"),
    baselineArm: "K1",
    treatmentArm: "K3",
  },
];

const trackA = [];
for (const source of SOURCES) {
  const report = JSON.parse(readFileSync(source.path, "utf8"));
  const models = [...new Set(report.cells.map((cell) => cell.model))].sort();
  for (const model of models) {
    const baseCell = report.cells.find((cell) => cell.model === model && cell.arm === source.baselineArm);
    const treatCell = report.cells.find((cell) => cell.model === model && cell.arm === source.treatmentArm);
    if (!baseCell || !treatCell) continue;
    const baseMap = new Map(baseCell.perTask.map((item) => [item.taskId, item]));
    const treatMap = new Map(treatCell.perTask.map((item) => [item.taskId, item]));
    const ids = [...baseMap.keys()].filter((id) => treatMap.has(id)).sort();
    const trials = ids.flatMap((taskId) => [
      { taskId, arm: "baseline", score: baseMap.get(taskId).passed ? 1 : 0, infraFailure: Boolean(baseMap.get(taskId).infraFailure) },
      { taskId, arm: "treatment", score: treatMap.get(taskId).passed ? 1 : 0, beaconFired: false, infraFailure: Boolean(treatMap.get(taskId).infraFailure) },
    ]);
    const failureTaskIds = ids.filter((id) => !baseMap.get(id).passed);
    const retainedTaskIds = ids.filter((id) => baseMap.get(id).passed);
    const verdict = await evaluateCredit({
      runId: `${RUN_ID}::${source.name}::${model}`,
      trials,
      failureTaskIds,
      retainedTaskIds,
      environmentChecks: { pre: true, post: true },
      sealedChecked: false,
      mode: "selection",
    });
    const entry = {
      source: source.name,
      model,
      baselineArm: source.baselineArm,
      treatmentArm: source.treatmentArm,
      baselinePassed: baseCell.passed,
      treatmentPassed: treatCell.passed,
      pairedTasks: ids.length,
      failureTasks: failureTaskIds,
      retainedTasks: retainedTaskIds,
      adopted: verdict.adopted,
      gates: verdict.gateResults,
      reason: verdict.reason,
      pairedZ: verdict.pairedZ,
    };
    trackA.push(entry);
    record("trackA_verdict", { source: entry.source, model: entry.model, adopted: entry.adopted, gates: entry.gates, reason: entry.reason });
  }
}
const trackAPass = trackA.every((item) => !item.adopted && item.gates.activation === false);

// ---- Track B: synthetic pipeline mechanics ----------------------------------
const FAILURE = ["f1", "f2", "f3", "f4"];
const RETAINED = ["r1", "r2", "r3", "r4"];
const syntheticSealed = {
  freezeId: "synthetic-pipeline-not-a-real-freeze",
  decisionsHash: "synthetic",
  suiteHash: "synthetic",
  scoredAt: "2026-11-27T00:00:00.000Z",
  passed: 8,
  total: 8,
  scored: true,
};
const syntheticRunId = `synthetic-pipeline-${RUN_ID}`;
const syntheticTrials = [...FAILURE, ...RETAINED].flatMap((taskId) => {
  const baseline = FAILURE.includes(taskId) ? 0 : 1;
  return [
    { taskId, arm: "baseline", score: baseline },
    { taskId, arm: "treatment", score: 1, beaconFired: true },
  ];
});
const syntheticVerdict = await evaluateCredit({
  runId: syntheticRunId,
  trials: syntheticTrials,
  failureTaskIds: FAILURE,
  retainedTaskIds: RETAINED,
  environmentChecks: { pre: true, post: true },
  sealedChecked: true,
  mode: "final",
  sealedReport: syntheticSealed,
});
record("trackB_synthetic_credit", {
  adopted: syntheticVerdict.adopted,
  gates: syntheticVerdict.gateResults,
  pairedZ: syntheticVerdict.pairedZ,
  failureTaskGain: syntheticVerdict.failureTaskGain,
  retainedTaskDrift: syntheticVerdict.retainedTaskDrift,
  admissionMargin: syntheticVerdict.admissionMargin,
  note: "SYNTHETIC: no real trials, no real sealed score, no gain claim",
});

const temp = mkdtempSync(join(tmpdir(), "ntox-e3-mechanics-"));
const root = join(temp, "genome");
const keyDir = join(temp, "keys");
const proposer = {
  propose: () => [{
    where: "prompt",
    why: "neutral-mechanics",
    rationale: "synthetic neutral marker used only to exercise gate mechanics",
    activation: { envVar: "NTOX_GENOME_ENABLE", value: "neutral-mechanics" },
    patches: [{ target: "prompt.txt", op: "append", content: "\n<!-- neutral gate-mechanics marker -->\n" }],
  }],
};
const evaluator = {
  evaluate: async () => ({ verdict: syntheticVerdict, sealedReport: syntheticSealed, cost: { tokens: 0, latencyMs: 0 } }),
};
const evo = await runEvolution({
  root,
  rounds: 2,
  evaluator,
  proposer,
  failures: [{ taskId: "f1", where: "prompt", why: "neutral-mechanics", detail: "synthetic" }],
  keyDir,
  gitEnabled: false,
});
const rollbacks = await Promise.all(evo.accepted.map(async (item) => ({ id: item.id, ...rollback(root, item.id) })));
const signaturesValid = evo.accepted.every((item) => item.signature.startsWith("ntox-genome-v1:ed25519:"));
const trackBPass = syntheticVerdict.adopted && evo.verdict === "accepted" && signaturesValid && rollbacks.every((item) => item.ok);
record("trackB_evolution", {
  verdict: evo.verdict,
  accepted: evo.accepted.length,
  rejected: evo.rejected.length,
  signaturesValid,
  rollbacks,
  violations: evo.violations,
  note: "SYNTHETIC MECHANICS ONLY; no real promotion",
});

const report = {
  runId: RUN_ID,
  codeCommit: CODE_COMMIT,
  decisionsFile: "preregistration-v10-e3-gate-mechanics.md",
  apiCalls: 0,
  sealedAccess: 0,
  gitOperations: 0,
  realPromotion: false,
  trackA: {
    description: "real paired trials from v5 and v9, neutral candidate, no activation beacon",
    cases: trackA,
    expected: "activation-gate rejection in every case",
    pass: trackAPass,
    note: "G2 mechanically evaluated on real trial data; no significance or Two-Gate rejection can be tested without fabricating a beacon",
  },
  trackB: {
    description: "synthetic credit verdict, synthetic sealed-like object, temporary genome and keys",
    credit: {
      adopted: syntheticVerdict.adopted,
      gates: syntheticVerdict.gateResults,
      pairedZ: syntheticVerdict.pairedZ,
      failureTaskGain: syntheticVerdict.failureTaskGain,
      retainedTaskDrift: syntheticVerdict.retainedTaskDrift,
      admissionMargin: syntheticVerdict.admissionMargin,
    },
    evolution: evo,
    rollbacks,
    signaturesValid,
    pass: trackBPass,
    note: "G3/G4 machinery exercised synthetically only; not a sealed result, not a promotion, not evidence of gain",
  },
  decision: trackAPass && trackBPass ? "MECHANICS PASS: inert candidate rejected on real data; synthetic promotion and rollback verified" : "MECHANICS FAIL: see track results",
  limitations: [
    "Track A cannot test significance or Two-Gate rejection without a fabricated activation beacon",
    "Track B uses synthetic trials and a synthetic sealed-like object",
    "No real candidate was promoted and no threshold was changed",
    "Review is agent-performed under explicit operator delegation, not independent human review",
  ],
};
writeFileSync(join(OUT, "gate-mechanics-report.json"), JSON.stringify(report, null, 2), "utf8");
writeFileSync(join(OUT, "run-report.md"), [
  `# E3/E8 gate mechanics — ${RUN_ID}`,
  "",
  `**Decision:** ${report.decision}`, "",
  "## Track A — real-data rejection (G2)", "",
  "| Source | Model | Baseline | Treatment | Adopted | Gates | Reason |",
  "|---|---|---:|---:|---|---|---|",
  ...trackA.map((item) => `| ${item.source} | ${item.model} | ${item.baselinePassed}/8 | ${item.treatmentPassed}/8 | ${item.adopted} | ${JSON.stringify(item.gates)} | ${item.reason} |`),
  "",
  `Pass: ${trackAPass}. No new API call; no sealed access.`, "",
  "## Track B — synthetic pipeline (G3/G4 machinery)", "",
  `Synthetic credit adopted: ${syntheticVerdict.adopted}; gates ${JSON.stringify(syntheticVerdict.gateResults)}; z ${syntheticVerdict.pairedZ}; failure gain ${syntheticVerdict.failureTaskGain}; retained drift ${syntheticVerdict.retainedTaskDrift}; margin ${syntheticVerdict.admissionMargin}.`,
  "",
  `Evolution verdict: ${evo.verdict}; accepted ${evo.accepted.length}; signatures valid ${signaturesValid}; rollback ok ${rollbacks.every((item) => item.ok)}; violations ${evo.violations.length}.`,
  "",
  "**This track is synthetic. It is not a sealed result, not a promotion, and not evidence that harness evolution improves anything.**", "",
  "## Limitations", "",
  ...report.limitations.map((item) => `- ${item}`), "",
].join("\n"), "utf8");

console.log(JSON.stringify({ runId: RUN_ID, out: OUT, trackAPass, trackBPass, decision: report.decision }, null, 2));
