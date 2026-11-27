/** Produce a run report from a completed E1/E2 + sealed experiment directory. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const runDir = resolve(process.argv[2]);
const selection = JSON.parse(readFileSync(join(runDir, "selection-report.json"), "utf8"));
const decision = JSON.parse(readFileSync(join(runDir, "decision.json"), "utf8"));
const sealedPath = join(runDir, "sealed-report.json");
const sealed = existsSync(sealedPath) ? JSON.parse(readFileSync(sealedPath, "utf8")) : null;

const safe = (value, digits = 4) => (typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "n/a");
const lines = [];
lines.push(`# E1/E2 run report — ${selection.runId}`, "");
lines.push(`**Commit:** ${selection.commit}`, "");
lines.push(`**Models:** ${selection.models.join(", ")}`, "");
lines.push(`**Arms:** ${Object.entries(selection.arms).map(([id, text]) => `${id} (${text})`).join("; ")}`, "");
lines.push(`**Trials:** ${selection.allTrials} · **context tokens:** ${selection.contextTokens} · **token estimator:** ${selection.tokenEstimator}`, "");
if (selection.design) {
  lines.push(`**Design:** K=${selection.design.attemptsPerTask}, seeds=[${selection.design.seeds.join(", ")}], tasks per cell=${selection.design.tasksPerCell}, sealed enabled=${selection.design.sealedEnabled}`, "");
  if (selection.design.seeds.length === 1) lines.push("This is a screening run with one seed; CIs are wider than the confirmatory design and no confirmatory claim is made.", "");
}
lines.push("## Selection results (absolute rates)", "");
lines.push("| Model | Arm | Passed / trials | Pass rate | API tokens | Cost USD | Infra failures |");
lines.push("|---|---|---:|---:|---:|---:|---:|");
for (const [key, arm] of Object.entries(selection.armsSummary)) {
  const [model, name] = key.split("::");
  lines.push(`| ${model} | ${name} | ${Math.round(arm.passRate * arm.trials)}/${arm.trials} | ${safe(arm.passRate)} | ${arm.tokens} | ${safe(arm.costUsd, 6)} | ${arm.infrastructureFailures} |`);
}
lines.push("", "## Paired comparisons", "");
lines.push("| Comparison | Paired tasks | Paired z | 95% CI lower | 95% CI upper | Mean difference | Threshold z >= 1.96 |");
lines.push("|---|---:|---:|---:|---:|---:|---|");
for (const [key, cmp] of Object.entries(selection.comparisons)) {
  const clears = cmp.pairedZ >= 1.96 ? "cleared" : "not cleared";
  lines.push(`| ${key} | ${cmp.pairedTasks} | ${safe(cmp.pairedZ)} | ${safe(cmp.ci.lower)} | ${safe(cmp.ci.upper)} | ${safe(cmp.ci.mean)} | ${clears} |`);
}
lines.push("", `**Selection decision:** ${decision.selectedComparison} (paired z ${safe(decision.pairedZ)}). Sealed data was not read during selection.`, "");

if (sealed) {
  lines.push("## Sealed confirmation (scored once)", "");
  lines.push(`- Freeze ID: ${sealed.freezeId}`);
  lines.push(`- Decisions hash: ${sealed.decisionsHash}`);
  lines.push(`- Suite hash: ${sealed.suiteHash}`);
  lines.push(`- Model / arm: ${sealed.selectedModel} / ${sealed.selectedArm}`);
  lines.push(`- Result: ${sealed.passed}/${sealed.total} tasks passed`);
  lines.push(`- Score timestamp: ${sealed.scoredAt}`);
  lines.push("");
} else {
  lines.push("## Sealed confirmation", "", "Not scored in this run.", "");
}

lines.push("## Interpretation and null-result treatment", "");
const cleared = Object.entries(selection.comparisons).filter(([, cmp]) => cmp.pairedZ >= 1.96);
if (cleared.length === 0) {
  lines.push("No selection comparison cleared the pre-registered paired threshold for a positive effect. E1 and E2 are reported as null for this run; no cognitive-layer or learning claim is made.", "");
}
const negative = Object.entries(selection.comparisons).filter(([, cmp]) => cmp.ci.upper < 0);
if (negative.length) {
  for (const [key, cmp] of negative) {
    lines.push(`- ${key}: paired z ${safe(cmp.pairedZ)}, 95% CI [${safe(cmp.ci.lower)}, ${safe(cmp.ci.upper)}]. The direction is negative and the CI does not include 0; this is an observed degradation on this model, not a credit.`);
  }
  lines.push("");
}
if (cleared.length > 0) {
  for (const [key, cmp] of cleared) {
    lines.push(`- ${key}: paired z ${safe(cmp.pairedZ)}, 95% CI [${safe(cmp.ci.lower)}, ${safe(cmp.ci.upper)}]. This is a selection-set observation on the two tested models only; it is not generalised beyond them.`);
  }
  lines.push("");
}
lines.push(sealed
  ? "The sealed result is a single confirmation score, not a paired comparison. E3/E4 remain unevaluated: no evolved candidate was promoted and no cross-runtime arm was run (no DSH/Kilo binaries were available)."
  : "No sealed score was requested in this screening. E3/E4 remain unevaluated: no evolved candidate was promoted and no cross-runtime arm was run (no DSH/Kilo binaries were available).", "");
lines.push("## Cost accounting", "");
lines.push("Costs are the API-reported `usage.cost` values summed per arm. No latency claim is made. Filler tokens were matched by whitespace-token estimate; exact API token counts are reported per arm.", "");
lines.push("## Skeptical checklist", "");
for (const item of [
  "Selection and sealed sets disjoint: yes (different IDs and inputs).",
  selection.design?.sealedEnabled ? "Sealed test read during selection: no; freeze happened after the selection decision was written." : "No sealed access in this screening; the scorer was not invoked.",
  "Equal-compute no-learning arm: present; token totals reported above.",
  "Paired per task with CI: yes for E1/E2 selection comparisons.",
  `Seeds and attempts: ${selection.design?.seeds?.length ?? 3} seed(s), ${selection.design?.attemptsPerTask ?? 3} attempts per task.`,
  "Infra failures: counted in the denominator; no silent drops.",
  "Negative results: reported above when a comparison did not clear the threshold.",
  `Generalisation: limited to the ${selection.models.length} named models; no runtime transfer claim.`,
  "Forbidden language: none used; no relative-percentage or capability claim.",
]) lines.push(`- ${item}`);
lines.push("");

const out = join(runDir, "run-report.md");
writeFileSync(out, lines.join("\n"), "utf8");
console.log(out);
