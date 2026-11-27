export { armEnablesCognition, armOverrides, ABLATION_ARMS, getArm, isMetaArmId } from "./ablation.js";
export type { MetaArm, MetaArmId } from "./ablation.js";
export {
  decideRouting,
  DEFAULT_DIRECT_SYSTEM_PROMPT,
  detectRoutingSignals,
  isRoutingMode,
  ROUTING_MODES,
  routingOverrides,
} from "./routing.js";
export type { RouteKind, RoutingDecision, RoutingMode, RoutingSignals } from "./routing.js";
export {
  generateRoutingStudyMarkdown,
  ROUTING_CASES,
  runRoutingStudy,
  saveRoutingStudyReport,
} from "./routing-study.js";
export type {
  RoutingArmSummary,
  RoutingCase,
  RoutingComparison,
  RoutingObservation,
  RoutingRunResult,
  RoutingRunner,
  RoutingStudyOptions,
  RoutingStudyReport,
} from "./routing-study.js";
export {
  buildBlindPairs,
  COGNITIVE_CASES,
  computeCognitiveGain,
  generateCognitiveGainMarkdown,
  parseBlindScore,
  scoreObjective,
} from "./cognitive-gain.js";
export type {
  BlindPair,
  BlindPairSet,
  CognitiveCase,
  CognitiveCategory,
  CognitiveGainReport,
  GainEvaluation,
  PairedAnswer,
} from "./cognitive-gain.js";
export { buildCurriculum, COGNITIVE_FAMILIES, CURRICULUM_FAMILIES } from "./curriculum.js";
export type { Curriculum, CurriculumOptions, CurriculumTask } from "./curriculum.js";
export {
  commandCheck,
  constraintCheck,
  containsAll,
  evaluateObjective,
  exactMatch,
  factRecall,
  normalize,
  numericMatch,
} from "./objective-evaluators.js";
export type { CheckSpec, ObjectiveResult } from "./objective-evaluators.js";
export { runNecessityChecks } from "./necessity.js";
export type { NecessityCheckResult, NecessityReport } from "./necessity.js";
export {
  analyzeLabeledTurns,
  generateLoopStudyMarkdown,
  runBanditVolumeSimulation,
  validateLabeledTurns,
} from "./loop-study.js";
export type { LabeledTurn, LoopStudyReport, ProxyMetric } from "./loop-study.js";
export { dominantComparison, runLongitudinal } from "./runner.js";
export type {
  ArmComparison,
  ArmRunResult,
  ArmTaskResult,
  EvalSession,
  EvalTurnResult,
  LongitudinalOptions,
  LongitudinalReport,
  SessionFactory,
} from "./runner.js";
export {
  clamp01,
  dimensionResult,
  grade,
  metricScore,
  renderScorecardMarkdown,
  suiteFingerprint,
  totalScore,
  verifySuite,
} from "./scorecard.js";
export type {
  DimensionResult,
  ReferenceBaseline,
  ScorecardDimension,
  ScorecardResult,
  ScorecardSuite,
  ScorecardTask,
  ScorecardTaskKind,
  TaskResult,
} from "./scorecard.js";
export {
  generateEvaluationReport,
  generateNecessityMarkdown,
  saveEvaluationReport,
  saveNecessityReport,
} from "./report.js";
export {
  bootstrapCI,
  cohensD,
  inverseNormal,
  linearSlope,
  mean,
  mulberry32,
  pairedDifferences,
  requiredPairedSampleSize,
  stddev,
  summarize,
  variance,
} from "./stats.js";
export type { ConfidenceInterval, PowerInput, RegressionResult } from "./stats.js";
export { DEFAULT_THRESHOLDS, evaluateCredit } from "./credit.js";
export type { CreditInput, CreditTrial, CreditVerdict, GateResults, SealedReportLike, Thresholds } from "./credit.js";
export { assertSelectionSafe, DEFAULT_SEALED_DIR, readSealedState } from "./sealed-gate.js";
export type { SealedGateState } from "./sealed-gate.js";
export { attributionFidelity, counterfactualAttribution, outcomeFromEvents } from "./attribution.js";
export type { AttributionResult, FidelityResult } from "./attribution.js";
export { ALL_PHYSIOLOGY_ARMS, estimateTokens, runPhysiologyArms } from "./memory-physiology.js";
export type {
  AccuracyPoint,
  ArmOptions,
  PhysiologyArm,
  PhysiologyArmResult,
  PhysiologyReport,
  PhysiologyTask,
  PhysiologyTaskRunner,
  RetrievalContext,
  TaskRunResult,
} from "./memory-physiology.js";
export { runPredictiveBranchingStudy } from "./predictive-branching.js";
export type {
  BranchingArm,
  BranchingRunResult,
  BranchingRunner,
  BranchingStudyOptions,
  BranchingStudyReport,
  BranchingTask,
} from "./predictive-branching.js";
