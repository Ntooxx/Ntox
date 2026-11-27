import { describe, expect, it } from "vitest";
import {
  buildBlindPairs,
  COGNITIVE_CASES,
  computeCognitiveGain,
  generateCognitiveGainMarkdown,
  parseBlindScore,
  scoreObjective,
} from "./cognitive-gain.js";

describe("cognitive gain", () => {
  it("provides 30 distinct questions across categories", () => {
    expect(COGNITIVE_CASES).toHaveLength(30);
    expect(new Set(COGNITIVE_CASES.map((item) => item.id)).size).toBe(30);
    expect(new Set(COGNITIVE_CASES.map((item) => item.question)).size).toBe(30);
    expect(new Set(COGNITIVE_CASES.map((item) => item.category)).size).toBeGreaterThanOrEqual(4);
  });

  it("builds deterministic blinded pairs", () => {
    const answers = COGNITIVE_CASES.slice(0, 4).map((item) => ({ caseId: item.id, lm: "lm", ntox: "ntox" }));
    const first = buildBlindPairs(answers);
    const second = buildBlindPairs(answers);
    expect(first).toEqual(second);
    expect(first.pairs.every((pair) => (pair.aIsNtox ? pair.a === "ntox" : pair.b === "ntox"))).toBe(true);
  });

  it("parses blind scores and objective keyword coverage", () => {
    expect(parseBlindScore("A=4, B=2", "a")).toBe(4);
    expect(parseBlindScore("A=4, B=2", "b")).toBe(2);
    expect(parseBlindScore("no scores", "a")).toBeNull();
    expect(scoreObjective("Le chiavi e i valori", ["chiave", "valore"])).toBe(1);
    expect(scoreObjective("niente", ["chiave", "valore"])).toBe(0);
  });

  it("computes gain and renders a report", () => {
    const cases = COGNITIVE_CASES.slice(0, 2);
    const answers = cases.map((item) => ({ caseId: item.id, lm: "risposta sbagliata", ntox: "chiave valore" }));
    const blind = buildBlindPairs(answers);
    const scores = new Map(blind.pairs.map((pair) => [pair.caseId, pair.aIsNtox ? { a: 5, b: 2 } : { a: 2, b: 5 }]));
    const report = computeCognitiveGain(answers, scores, blind, {
      generatedAt: 0,
      model: "gemma",
      judgeModel: "gemma",
      temperature: 0.7,
      maxTokens: 640,
    });
    expect(report.cases).toBe(2);
    expect(report.wins).toBe(2);
    expect(report.blindScoreGain).toBe(3);
    expect(report.objectiveGain).not.toBeNull();
    expect(generateCognitiveGainMarkdown(report)).toContain("Cognitive Gain: NTOX harness vs raw LM Studio");
  });
});
