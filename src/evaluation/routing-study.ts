import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { countTokensExact } from "../core/llm.js";
import { decideRouting, type RouteKind, type RoutingDecision, type RoutingMode } from "./routing.js";

export interface RoutingCase {
  id: string;
  input: string;
  expectedRoute?: RouteKind;
}

export const ROUTING_CASES: readonly RoutingCase[] = [
  { id: "lua-concept", input: "Come funziona una table in Lua?", expectedRoute: "direct" },
  { id: "lua-version", input: "What changed in the latest Lua version?", expectedRoute: "grounded" },
  {
    id: "research-gap",
    input: "Is there prior work on adaptive routing for small local models?",
    expectedRoute: "grounded",
  },
  { id: "memory-recall", input: "Remember the codename we decided last time?", expectedRoute: "agentic" },
  { id: "workspace", input: "Run the tests in this repository", expectedRoute: "agentic" },
] as const;

export interface RoutingObservation {
  caseId: string;
  arm: RoutingMode;
  route: RouteKind;
  confidence: number;
  reasons: string[];
  suppressSearch: boolean;
  suppressCognitiveSections: boolean;
  suppressTools: boolean;
  systemPrompt: string;
  systemPromptTokens: number;
  inputTokens: number;
  outputTokens: number;
  modelCalls: number;
  toolCalls: number;
  durationMs: number;
  temperature: number | null;
  maxTokens: number | null;
  response: string;
}

export interface RoutingArmSummary {
  arm: RoutingMode;
  observations: number;
  expectedRouteMatches: number;
  systemPromptTokens: number;
  inputTokens: number;
  outputTokens: number;
  modelCalls: number;
  toolCalls: number;
  durationMs: number;
}

export interface RoutingComparison {
  baselineArm: RoutingMode;
  candidateArm: RoutingMode;
  deltas: Record<
    "systemPromptTokens" | "inputTokens" | "outputTokens" | "modelCalls" | "toolCalls" | "durationMs",
    { baseline: number; candidate: number; delta: number; percent: number }
  >;
}

export interface RoutingStudyReport {
  generatedAt: number;
  cases: RoutingCase[];
  arms: RoutingMode[];
  repetitions: number;
  observations: RoutingObservation[];
  summaries: RoutingArmSummary[];
  comparison: RoutingComparison | null;
}

export interface RoutingRunResult {
  response: string;
  systemPrompt?: string;
  systemPromptTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
  modelCalls?: number;
  toolCalls?: number;
  durationMs?: number;
  temperature?: number;
  maxTokens?: number;
}

export type RoutingRunner = (input: {
  routingCase: RoutingCase;
  arm: RoutingMode;
  decision: RoutingDecision;
}) => Promise<RoutingRunResult>;

export interface RoutingStudyOptions {
  cases?: readonly RoutingCase[];
  arms?: readonly RoutingMode[];
  repetitions?: number;
  baselineArm?: RoutingMode;
  candidateArm?: RoutingMode;
  runner: RoutingRunner;
  onProgress?: (message: string) => void;
}

const METRICS = ["systemPromptTokens", "inputTokens", "outputTokens", "modelCalls", "toolCalls", "durationMs"] as const;

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function summarize(
  arm: RoutingMode,
  observations: RoutingObservation[],
  cases: readonly RoutingCase[],
): RoutingArmSummary {
  const expected = new Map(cases.filter((c) => c.expectedRoute).map((c) => [c.id, c.expectedRoute as RouteKind]));
  return {
    arm,
    observations: observations.length,
    expectedRouteMatches: observations.filter((observation) => expected.get(observation.caseId) === observation.route)
      .length,
    systemPromptTokens: mean(observations.map((o) => o.systemPromptTokens)),
    inputTokens: mean(observations.map((o) => o.inputTokens)),
    outputTokens: mean(observations.map((o) => o.outputTokens)),
    modelCalls: mean(observations.map((o) => o.modelCalls)),
    toolCalls: mean(observations.map((o) => o.toolCalls)),
    durationMs: mean(observations.map((o) => o.durationMs)),
  };
}

function compare(
  baselineArm: RoutingMode,
  candidateArm: RoutingMode,
  summaries: RoutingArmSummary[],
): RoutingComparison | null {
  const baseline = summaries.find((summary) => summary.arm === baselineArm);
  const candidate = summaries.find((summary) => summary.arm === candidateArm);
  if (!baseline || !candidate) return null;
  const deltas = {} as RoutingComparison["deltas"];
  for (const metric of METRICS) {
    const base = baseline[metric];
    const next = candidate[metric];
    deltas[metric] = {
      baseline: base,
      candidate: next,
      delta: next - base,
      percent: base === 0 ? 0 : ((next - base) / base) * 100,
    };
  }
  return { baselineArm, candidateArm, deltas };
}

export async function runRoutingStudy(options: RoutingStudyOptions): Promise<RoutingStudyReport> {
  const cases = [...(options.cases ?? ROUTING_CASES)];
  const arms = [...(options.arms ?? (["legacy", "auto", "direct"] as RoutingMode[]))];
  const repetitions = Math.max(1, options.repetitions ?? 1);
  const observations: RoutingObservation[] = [];

  for (const arm of arms) {
    for (const routingCase of cases) {
      for (let repetition = 1; repetition <= repetitions; repetition++) {
        const decision = decideRouting(routingCase.input, arm);
        options.onProgress?.(`[${arm}] ${routingCase.id} ${repetition}/${repetitions}`);
        const started = Date.now();
        const result = await options.runner({ routingCase, arm, decision });
        const systemPrompt = result.systemPrompt ?? "";
        const response = result.response ?? "";
        observations.push({
          caseId: routingCase.id,
          arm,
          route: decision.route,
          confidence: decision.confidence,
          reasons: [...decision.reasons],
          suppressSearch: decision.suppressSearch,
          suppressCognitiveSections: decision.suppressCognitiveSections,
          suppressTools: decision.suppressTools,
          systemPrompt,
          systemPromptTokens: result.systemPromptTokens ?? (await countTokensExact(systemPrompt)),
          inputTokens: result.inputTokens ?? (await countTokensExact(systemPrompt + routingCase.input)),
          outputTokens: result.outputTokens ?? (await countTokensExact(response)),
          modelCalls: result.modelCalls ?? 0,
          toolCalls: result.toolCalls ?? 0,
          durationMs: result.durationMs ?? Date.now() - started,
          temperature: result.temperature ?? null,
          maxTokens: result.maxTokens ?? null,
          response,
        });
      }
    }
  }

  const summaries = arms.map((arm) =>
    summarize(
      arm,
      observations.filter((o) => o.arm === arm),
      cases,
    ),
  );
  const baselineArm = options.baselineArm ?? "legacy";
  const candidateArm = options.candidateArm ?? "direct";
  return {
    generatedAt: Date.now(),
    cases,
    arms,
    repetitions,
    observations,
    summaries,
    comparison: compare(baselineArm, candidateArm, summaries),
  };
}

export function generateRoutingStudyMarkdown(report: RoutingStudyReport): string {
  const lines: string[] = [
    "# Adaptive routing A/B study",
    "",
    `Generated: ${new Date(report.generatedAt).toISOString()}`,
    `Cases: ${report.cases.length}; arms: ${report.arms.join(", ")}; repetitions: ${report.repetitions}`,
    `Sampling: temperature=${report.observations[0]?.temperature ?? "n/a"}; maxTokens=${report.observations[0]?.maxTokens ?? "n/a"}`,
    `Sampling identical across arms: ${new Set(report.observations.map((o) => `${o.temperature}:${o.maxTokens}`)).size <= 1}`,
    "",
    "## Arms",
    "",
    "| Arm | Observations | Expected routes | System prompt tok | Input tok | Output tok | Model calls | Tool calls | Duration ms |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const summary of report.summaries) {
    lines.push(
      `| ${summary.arm} | ${summary.observations} | ${summary.expectedRouteMatches} | ${summary.systemPromptTokens.toFixed(1)} | ${summary.inputTokens.toFixed(1)} | ${summary.outputTokens.toFixed(1)} | ${summary.modelCalls.toFixed(2)} | ${summary.toolCalls.toFixed(2)} | ${summary.durationMs.toFixed(0)} |`,
    );
  }
  if (report.comparison) {
    const { baselineArm, candidateArm, deltas } = report.comparison;
    lines.push(
      "",
      `## ${candidateArm} vs ${baselineArm}`,
      "",
      "| Metric | Baseline | Candidate | Delta | Delta % |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const metric of METRICS) {
      const value = deltas[metric];
      lines.push(
        `| ${metric} | ${value.baseline.toFixed(2)} | ${value.candidate.toFixed(2)} | ${value.delta.toFixed(2)} | ${value.percent.toFixed(1)} |`,
      );
    }
  }
  lines.push(
    "",
    "## Per-case decisions",
    "",
    "| Case | Arm | Route | Confidence | Search | Cognitive | Tools |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  );
  for (const observation of report.observations) {
    lines.push(
      `| ${observation.caseId} | ${observation.arm} | ${observation.route} | ${observation.confidence.toFixed(2)} | ${observation.suppressSearch ? "off" : "on"} | ${observation.suppressCognitiveSections ? "off" : "on"} | ${observation.suppressTools ? "off" : "on"} |`,
    );
  }
  return `${lines.join("\n")}\n`;
}

export function saveRoutingStudyReport(report: RoutingStudyReport, dir?: string): { jsonPath: string; mdPath: string } {
  const target = dir ?? join(process.cwd(), "experiments", "routing");
  mkdirSync(target, { recursive: true });
  const stamp = new Date(report.generatedAt).toISOString().slice(0, 10);
  const jsonPath = join(target, `routing-study-${stamp}.json`);
  const mdPath = join(target, `routing-study-${stamp}.md`);
  writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  writeFileSync(mdPath, generateRoutingStudyMarkdown(report));
  return { jsonPath, mdPath };
}
