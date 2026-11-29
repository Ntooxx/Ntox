import { randomUUID } from "node:crypto";
import { LOCAL_HASH_TAG, localEmbedder, type EmbeddedVector } from "../memory/embedding-service.js";
import { MemoryStore } from "../memory/episodic.js";
import { TheoryMemory } from "../memory/theory-memory.js";
import { MistakeJournal } from "../meta/mistakes.js";
import { classifyQuery, getStrategyPrompt } from "../meta/strategist.js";
import { ProcedureStore } from "../memory/procedure-store.js";
import { renderProcedureForPrompt } from "../memory/procedure-reuse.js";
import type { PlaybookStore } from "../memory/playbook.js";
import { applyPlaybookCredit, normalizePlaybookOptions, preparePlaybookStep } from "./playbook-injection.js";
import type * as Playbook from "./playbook-injection.js";
import { createEpisode, errorMessage, renderPrompt, renderToolRecovery, turnKey } from "./layer-utils.js";
import { SkillRegistry } from "../skills/registry.js";
import type { Episode, PrimitiveRepresentation, QueryType } from "../types/index.js";
import { CognitiveKernel } from "./kernel.js";
import { emptyAttribution, type EventAttribution, type PolicyDecisionAnnotation } from "../kernel/execution-event.js";
import type { EventLogWriter } from "../kernel/event-log.js";
import { recordLayerEvent, type LayerEventInput } from "./event-recording.js";

export type {
  EventAttribution,
  ExecutionEvent,
  ExecutionEventInput,
  ExecutionEventKind,
  PolicyDecisionAnnotation,
} from "../kernel/execution-event.js";

/**
 * Backward compatible: the original `CognitiveEmbedder` returned a bare `number[]`
 * (implicitly the local-hash space). New embedders may return a tagged `EmbeddedVector`.
 */
export type CognitiveEmbedderResult = EmbeddedVector | number[] | null;
export type CognitiveEmbedder = (text: string) => CognitiveEmbedderResult | Promise<CognitiveEmbedderResult>;

export interface CognitiveStepInput {
  sessionId: string;
  userMessage: string;
  turnId?: string;
  embedding?: number[] | null;
  embeddingModel?: string;
  workspace?: string;
  metadata?: Record<string, string>;
  includeSections?: boolean;
  deferPlaybookActivation?: boolean;
  /** Correlation IDs supplied by the enclosing runtime. */
  runId?: string;
  attribution?: Partial<EventAttribution>;
  policyDecision?: PolicyDecisionAnnotation;
  modelCallIds?: string[];
}

export interface CognitiveContextSection {
  name: "strategy" | "patterns" | "memory" | "theories" | "corrections" | "recovery" | "procedures" | "playbook";
  content: string;
}

export interface CognitiveStepContext {
  sessionId: string;
  turnId?: string;
  queryType: QueryType;
  primitive?: PrimitiveRepresentation;
  embedding: number[] | null;
  sections: CognitiveContextSection[];
  prompt: string;
  diagnostics: CognitiveDiagnostics;
  /** Call once with the final prompt (or an empty string when discarded). */
  confirmPrompt?: (prompt: string) => void;
}

interface CognitiveDiagnostics extends Playbook.PlaybookDiagnostics {
  patternCount: number;
  memoryIncluded: boolean;
  theoryIncluded: boolean;
  correctionIncluded: boolean;
  recoveryIncluded: boolean;
  proceduresIncluded: boolean;
  errors: string[];
}

export interface CognitiveToolResult {
  sessionId: string;
  toolName: string;
  success: boolean;
  turnId?: string;
  error?: string;
  durationMs?: number;
  metadata?: Record<string, string | number | boolean>;
  runId?: string;
  attribution?: Partial<EventAttribution>;
  policyDecision?: PolicyDecisionAnnotation;
  modelCallIds?: string[];
}

export interface CognitiveCorrection {
  correction: string;
  topicKey?: string;
  wrongAnswer?: string;
}

export interface CognitiveTurnResult {
  sessionId: string;
  userMessage: string;
  assistantResponse: string;
  turnId?: string;
  embedding?: number[] | null;
  embeddingModel?: string;
  correction?: CognitiveCorrection;
  /** Signed score from an external evaluator; null when the turn has no ground truth. */
  objective?: number | null;
  runId?: string;
  attribution?: Partial<EventAttribution>;
  policyDecision?: PolicyDecisionAnnotation;
  modelCallIds?: string[];
}

export interface CognitiveLearningResult extends Playbook.PlaybookLearning {
  sessionId: string;
  turnId?: string;
  memoryId?: string;
  mistakeId?: string;
  theoryUpdated: boolean;
  compiledPatterns: { name: string; abstract: boolean }[];
  toolOutcomes: CognitiveToolResult[];
  review: {
    gaps: string[];
    shouldRetry: boolean;
    correctionPrompt: string;
  };
  errors: string[];
}

export interface CognitiveLayer {
  beforeStep(input: CognitiveStepInput): Promise<CognitiveStepContext>;
  afterTool(result: CognitiveToolResult): Promise<void>;
  afterTurn(turn: CognitiveTurnResult): Promise<CognitiveLearningResult>;
}

export interface CognitiveLayerOptions extends Partial<Playbook.PlaybookOptions> {
  cognitionEnabled?: boolean;
  memoryEnabled?: boolean;
  theoryEnabled?: boolean;
  mistakesEnabled?: boolean;
  strategyEnabled?: boolean;
  storeEnabled?: boolean;
  proceduresEnabled?: boolean;
  memoryRetrievalCount?: number;
  maxToolOutcomesPerTurn?: number;
  embed?: CognitiveEmbedder;
}

export interface CognitiveLayerServices extends Playbook.PlaybookServices {
  kernel?: CognitiveKernel;
  memory?: MemoryStore;
  theoryMemory?: TheoryMemory;
  mistakes?: MistakeJournal;
  skillRegistry?: SkillRegistry;
  procedureStore?: ProcedureStore;
  /** Optional Phase 1 recorder. When absent, the layer behaves exactly as before. */
  eventLog?: EventLogWriter;
  runId?: string;
}

interface PendingStep extends Playbook.PlaybookPending {
  userMessage: string;
  embedding: number[] | null;
  embeddingModel?: string;
}

const EMPTY_REVIEW = {
  gaps: [] as string[],
  shouldRetry: false,
  correctionPrompt: "",
};

export class NtoxCognitiveLayer implements CognitiveLayer {
  private readonly options: Required<Omit<CognitiveLayerOptions, "embed">>;
  private readonly embed: CognitiveEmbedder;
  private readonly kernel: CognitiveKernel;
  private readonly memory: MemoryStore;
  private readonly theoryMemory: TheoryMemory;
  private readonly mistakes: MistakeJournal;
  private readonly procedureStore?: ProcedureStore;
  private readonly playbookStore?: PlaybookStore;
  private readonly pendingSteps = new Map<string, PendingStep>();
  private readonly toolOutcomes = new Map<string, CognitiveToolResult[]>();
  private readonly recentToolFailures = new Map<string, CognitiveToolResult[]>();
  private readonly eventLog?: EventLogWriter;
  private readonly runId: string;

  constructor(options: CognitiveLayerOptions = {}, services: CognitiveLayerServices = {}) {
    this.options = {
      cognitionEnabled: options.cognitionEnabled ?? true,
      memoryEnabled: options.memoryEnabled ?? true,
      theoryEnabled: options.theoryEnabled ?? true,
      mistakesEnabled: options.mistakesEnabled ?? true,
      strategyEnabled: options.strategyEnabled ?? true,
      storeEnabled: options.storeEnabled ?? true,
      ...normalizePlaybookOptions(options),
      proceduresEnabled: options.proceduresEnabled ?? false,
      memoryRetrievalCount: Math.max(1, options.memoryRetrievalCount ?? 5),
      maxToolOutcomesPerTurn: Math.max(1, options.maxToolOutcomesPerTurn ?? 20),
    };
    this.embed = options.embed ?? ((text) => localEmbedder.embedSync(text));
    const registry = services.skillRegistry ?? new SkillRegistry();
    this.kernel = services.kernel ?? new CognitiveKernel(registry);
    this.memory = services.memory ?? new MemoryStore();
    this.theoryMemory = services.theoryMemory ?? new TheoryMemory();
    this.mistakes = services.mistakes ?? new MistakeJournal();
    this.procedureStore = services.procedureStore;
    this.playbookStore = services.playbookStore;
    this.eventLog = services.eventLog;
    this.runId = services.runId ?? `run_${randomUUID().slice(0, 8)}`;
    this.kernel.setEnabled(this.options.cognitionEnabled);
  }

  private record(input: LayerEventInput): string | null {
    return recordLayerEvent(this.eventLog, this.runId, input);
  }

  setStoreFlags(flags: {
    cognitionEnabled?: boolean;
    memoryEnabled?: boolean;
    theoryEnabled?: boolean;
    mistakesEnabled?: boolean;
    strategyEnabled?: boolean;
    storeEnabled?: boolean;
    proceduresEnabled?: boolean;
    playbookEnabled?: boolean;
    playbookHoldoutRatio?: number;
    memoryRetrievalCount?: number;
  }): void {
    if (flags.memoryRetrievalCount !== undefined) {
      flags = { ...flags, memoryRetrievalCount: Math.max(1, flags.memoryRetrievalCount) };
    }
    if (flags.playbookHoldoutRatio !== undefined) {
      flags = { ...flags, playbookHoldoutRatio: Math.max(0, Math.min(1, flags.playbookHoldoutRatio)) };
    }
    Object.assign(this.options, flags);
    if (flags.cognitionEnabled !== undefined) this.kernel.setEnabled(flags.cognitionEnabled);
  }

  async beforeStep(input: CognitiveStepInput): Promise<CognitiveStepContext> {
    const errors: string[] = [];
    const sections: CognitiveContextSection[] = [];
    const includeSections = input.includeSections !== false;
    const queryType = classifyQuery(input.userMessage);
    const embedded = await this.resolveEmbedding(input.userMessage, input.embedding, input.embeddingModel, errors);
    const embedding = embedded?.vector ?? null;
    let primitive: PrimitiveRepresentation | undefined;
    let patternCount = 0;

    if (includeSections && this.options.strategyEnabled) {
      sections.push({ name: "strategy", content: getStrategyPrompt(queryType) });
    }

    if (this.options.cognitionEnabled) {
      try {
        const result = this.kernel.process(input.userMessage);
        primitive = result.primitive;
        patternCount = result.patterns.length;
        if (includeSections && result.cognitiveContext.trim()) {
          sections.push({ name: "patterns", content: result.cognitiveContext });
        }
      } catch (error) {
        errors.push(errorMessage("cognition", error));
      }
    }

    let correctionIncluded = false;
    if (includeSections && this.options.mistakesEnabled && this.options.storeEnabled) {
      try {
        const context = this.mistakes.buildMistakesContext(input.userMessage);
        if (context.trim()) {
          correctionIncluded = true;
          sections.push({ name: "corrections", content: context });
        }
      } catch (error) {
        errors.push(errorMessage("mistakes", error));
      }
    }

    let proceduresIncluded = false;
    if (includeSections && this.options.proceduresEnabled && this.options.storeEnabled && this.procedureStore) {
      try {
        const retrieved = this.procedureStore.retrieve(
          { text: input.userMessage, embedding: embedding ?? undefined, embeddingModel: embedded?.model },
          this.options.memoryRetrievalCount,
        );
        for (const item of retrieved.filter((entry) => entry.procedure.state === "verified").slice(0, 3)) {
          proceduresIncluded = true;
          sections.push({ name: "procedures", content: renderProcedureForPrompt(item.procedure) });
        }
      } catch (error) {
        errors.push(errorMessage("procedures", error));
      }
    }

    const playbook: Playbook.PlaybookStepOutcome =
      this.options.playbookEnabled && this.playbookStore
        ? preparePlaybookStep(this.playbookStore, this.options, { ...input, includeSections })
        : { content: "", holdout: false, errors: [] };
    const playbookIncluded = Boolean(playbook.content);
    const playbookHoldout = playbook.holdout;
    errors.push(...playbook.errors);
    if (playbook.content) sections.push({ name: "playbook", content: playbook.content });

    const failures = includeSections ? (this.recentToolFailures.get(input.sessionId) ?? []) : [];
    let recoveryIncluded = false;
    if (failures.length > 0) {
      recoveryIncluded = true;
      sections.push({ name: "recovery", content: renderToolRecovery(failures) });
      this.recentToolFailures.delete(input.sessionId);
    }

    let memoryIncluded = false;
    if (includeSections && this.options.memoryEnabled && this.options.storeEnabled) {
      try {
        const context = this.memory.buildMemoryContext(
          embedding,
          this.options.memoryRetrievalCount,
          embedded?.model,
          input.userMessage,
        );
        if (context.trim()) {
          memoryIncluded = true;
          sections.push({ name: "memory", content: context });
        }
      } catch (error) {
        errors.push(errorMessage("memory", error));
      }
    }

    let theoryIncluded = false;
    if (includeSections && this.options.theoryEnabled && this.options.storeEnabled) {
      try {
        const context = this.theoryMemory.buildTheoryContext(input.userMessage);
        if (context.trim()) {
          theoryIncluded = true;
          sections.push({ name: "theories", content: context });
        }
      } catch (error) {
        errors.push(errorMessage("theory", error));
      }
    }

    this.pendingSteps.set(turnKey(input.sessionId, input.turnId), {
      userMessage: input.userMessage,
      embedding,
      embeddingModel: embedded?.model,
      ...(playbook.beacon === undefined ? {} : { playbookBeacon: playbook.beacon }),
      ...(playbookHoldout ? { playbookHoldout: true } : {}),
    });

    const context: CognitiveStepContext = {
      sessionId: input.sessionId,
      ...(input.turnId === undefined ? {} : { turnId: input.turnId }),
      queryType,
      ...(primitive === undefined ? {} : { primitive }),
      embedding,
      sections,
      prompt: renderPrompt(sections),
      diagnostics: {
        patternCount,
        memoryIncluded,
        theoryIncluded,
        correctionIncluded,
        recoveryIncluded,
        proceduresIncluded,
        playbookIncluded,
        playbookHoldout,
        errors,
      },
    };
    const recordContext = (activeSections: CognitiveContextSection[]) => {
      const recordError = this.record({
        ...(input.runId === undefined ? {} : { runId: input.runId }),
        ...(input.turnId === undefined ? {} : { turnId: input.turnId }),
        kind: "beforeStep",
        payload: {
          sessionId: input.sessionId,
          userMessage: input.userMessage,
          queryType,
          sectionNames: sections.map((section) => section.name),
          diagnostics: { ...context.diagnostics, errors: [...errors] },
          playbookHoldout,
          playbookBulletIds: playbook.beacon?.bulletIds ?? [],
        },
        ...(input.policyDecision === undefined ? {} : { policyDecision: input.policyDecision }),
        ...(input.modelCallIds === undefined ? {} : { modelCallIds: input.modelCallIds }),
        attribution: {
          ...emptyAttribution(),
          activeSections: activeSections.map((section) => section.name),
          playbookIds: playbook.beacon?.bulletIds ?? [],
          ...input.attribution,
        },
      });
      if (recordError) errors.push(recordError);
    };
    if (input.deferPlaybookActivation) {
      let confirmed = false;
      context.confirmPrompt = (prompt) => {
        if (confirmed) return;
        confirmed = true;
        try {
          playbook.beacon = playbook.confirmPrompt?.(prompt);
        } catch (error) {
          errors.push(errorMessage("playbook-activation", error));
        }
        context.diagnostics.playbookIncluded = playbook.beacon?.fired === true;
        recordContext(sections.filter((section) => prompt.includes(section.content)));
      };
    } else recordContext(sections);
    return context;
  }

  async afterTool(result: CognitiveToolResult): Promise<void> {
    const key = turnKey(result.sessionId, result.turnId);
    const outcomes = this.toolOutcomes.get(key) ?? [];
    outcomes.push({ ...result });
    this.toolOutcomes.set(key, outcomes.slice(-this.options.maxToolOutcomesPerTurn));
    this.record({
      ...(result.runId === undefined ? {} : { runId: result.runId }),
      ...(result.turnId === undefined ? {} : { turnId: result.turnId }),
      kind: "afterTool",
      payload: {
        sessionId: result.sessionId,
        toolName: result.toolName,
        success: result.success,
        ...(result.error === undefined ? {} : { error: result.error }),
        ...(result.durationMs === undefined ? {} : { durationMs: result.durationMs }),
      },
      ...(result.policyDecision === undefined ? {} : { policyDecision: result.policyDecision }),
      ...(result.modelCallIds === undefined ? {} : { modelCallIds: result.modelCallIds }),
      attribution: {
        ...emptyAttribution(),
        toolResultSequences: outcomes.map((_, index) => index),
        ...result.attribution,
      },
    });
  }

  async afterTurn(turn: CognitiveTurnResult): Promise<CognitiveLearningResult> {
    const key = turnKey(turn.sessionId, turn.turnId);
    const pending = this.pendingSteps.get(key);
    const errors: string[] = [];
    const userMessage = turn.userMessage || pending?.userMessage || "";
    const embedded = await this.resolveEmbedding(
      userMessage,
      turn.embedding === undefined ? pending?.embedding : turn.embedding,
      turn.embeddingModel ?? pending?.embeddingModel,
      errors,
    );
    let episode: Episode | undefined;
    let memoryId: string | undefined;
    let mistakeId: string | undefined;
    let playbookCredit: Playbook.PlaybookLearning["playbookCredit"];
    let theoryUpdated = false;
    let compiledPatterns: { name: string; abstract: boolean }[] = [];
    let review = { ...EMPTY_REVIEW, gaps: [] as string[] };

    if (this.options.memoryEnabled && this.options.storeEnabled) {
      try {
        episode = this.memory.addEpisode(
          turn.sessionId,
          userMessage,
          turn.assistantResponse,
          embedded?.vector ?? [],
          embedded?.model,
        );
        memoryId = episode.id;
      } catch (error) {
        errors.push(errorMessage("memory", error));
      }
    }

    if (this.options.theoryEnabled && this.options.storeEnabled) {
      try {
        const learningEpisode = episode ?? createEpisode(turn, userMessage, embedded);
        this.theoryMemory.processEpisode(learningEpisode);
        theoryUpdated = true;
      } catch (error) {
        errors.push(errorMessage("theory", error));
      }
    }

    if (this.options.cognitionEnabled && this.options.storeEnabled) {
      try {
        const result = this.kernel.process(userMessage, turn.assistantResponse, turn.objective ?? null);
        compiledPatterns = result.compiledPatterns;
      } catch (error) {
        errors.push(errorMessage("cognition", error));
      }
    }
    if (this.options.cognitionEnabled) {
      try {
        review = this.kernel.review(userMessage, turn.assistantResponse);
      } catch (error) {
        errors.push(errorMessage("review", error));
      }
    }

    if (this.options.mistakesEnabled && this.options.storeEnabled && turn.correction) {
      try {
        const mistake = this.mistakes.add(
          turn.correction.topicKey ?? userMessage.slice(0, 80),
          userMessage,
          turn.correction.wrongAnswer ?? turn.assistantResponse,
          turn.correction.correction,
          "user-correction",
        );
        this.memory.applyCorrectionToDurableMemories(turn.correction);
        mistakeId = mistake.id;
      } catch (error) {
        errors.push(errorMessage("mistakes", error));
      }
    }

    if (this.options.playbookEnabled && this.playbookStore && pending?.playbookHoldout !== true) {
      const outcome = applyPlaybookCredit(this.playbookStore, this.options, turn);
      playbookCredit = outcome.credit;
      errors.push(...outcome.errors);
    }

    const outcomes = this.toolOutcomes.get(key) ?? [];
    const failures = outcomes.filter((outcome) => !outcome.success).slice(-3);
    if (failures.length > 0) {
      this.recentToolFailures.set(turn.sessionId, failures);
    }
    this.pendingSteps.delete(key);
    this.toolOutcomes.delete(key);

    const learning: CognitiveLearningResult = {
      sessionId: turn.sessionId,
      ...(turn.turnId === undefined ? {} : { turnId: turn.turnId }),
      ...(memoryId === undefined ? {} : { memoryId }),
      ...(mistakeId === undefined ? {} : { mistakeId }),
      theoryUpdated,
      compiledPatterns,
      toolOutcomes: outcomes,
      review,
      ...(playbookCredit === undefined ? {} : { playbookCredit }),
      errors,
    };
    const recordError = this.record({
      ...(turn.runId === undefined ? {} : { runId: turn.runId }),
      ...(turn.turnId === undefined ? {} : { turnId: turn.turnId }),
      kind: "afterTurn",
      payload: {
        sessionId: turn.sessionId,
        userMessage: turn.userMessage,
        assistantResponse: turn.assistantResponse,
        memoryId: memoryId ?? null,
        mistakeId: mistakeId ?? null,
        theoryUpdated,
        compiledPatternNames: compiledPatterns.map((pattern) => pattern.name),
        toolOutcomeCount: outcomes.length,
        review,
      },
      ...(turn.policyDecision === undefined ? {} : { policyDecision: turn.policyDecision }),
      ...(turn.modelCallIds === undefined ? {} : { modelCallIds: turn.modelCallIds }),
      attribution: {
        ...emptyAttribution(),
        memoryIds: memoryId ? [memoryId] : [],
        predictionIds: compiledPatterns.map((pattern) => pattern.name),
        ...turn.attribution,
      },
    });
    if (recordError) errors.push(recordError);
    return learning;
  }

  private async resolveEmbedding(
    text: string,
    provided: number[] | null | undefined,
    providedModel: string | undefined,
    errors: string[],
  ): Promise<EmbeddedVector | null> {
    if (!this.options.storeEnabled || (!this.options.memoryEnabled && !this.options.theoryEnabled)) return null;
    if (provided !== undefined) {
      return provided === null ? null : { vector: provided, model: providedModel ?? LOCAL_HASH_TAG };
    }
    try {
      const result = await this.embed(text);
      if (result === null) return null;
      // Legacy bare-vector embedders produce local-hash vectors; preserve their space.
      return Array.isArray(result) ? { vector: result, model: LOCAL_HASH_TAG } : result;
    } catch (error) {
      errors.push(errorMessage("embedding", error));
      return localEmbedder.embedSync(text);
    }
  }
}

export function createCognitiveLayer(
  options: CognitiveLayerOptions = {},
  services: CognitiveLayerServices = {},
): CognitiveLayer {
  return new NtoxCognitiveLayer(options, services);
}
