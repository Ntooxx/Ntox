import { NtoxCognitiveLayer } from "../../../dist/cognition/index.js";
import { MemoryStore } from "../../../dist/memory/episodic.js";
import { TheoryMemory } from "../../../dist/memory/theory-memory.js";
import { MistakeJournal } from "../../../dist/meta/mistakes.js";
import { SkillRegistry } from "../../../dist/skills/registry.js";
import { ProcedureStore } from "../../../dist/memory/procedure-store.js";
import { proposeProcedureCandidate } from "../../../dist/memory/procedure-candidates.js";
import type { ProcedureStep } from "../../../dist/memory/procedure-store.js";
import type { PlaybookStore } from "../../../dist/memory/playbook.js";
import { emptyAttribution } from "../../../dist/kernel/execution-event.js";
import type { EventLogWriter } from "../../../dist/kernel/event-log.js";
import type { NtoxHarnessConfig, PreStepInput, ToolResultInput, TurnEndInput } from "./types.js";

export interface NtoxHarnessServices {
  memory?: MemoryStore;
  theoryMemory?: TheoryMemory;
  mistakes?: MistakeJournal;
  skillRegistry?: SkillRegistry;
  procedureStore?: ProcedureStore;
  playbookStore?: PlaybookStore;
  eventLog?: EventLogWriter;
  runId?: string;
}

export interface TurnEndOutcome {
  learning: Awaited<ReturnType<NtoxCognitiveLayer["afterTurn"]>>;
  candidate?: Awaited<ReturnType<typeof proposeProcedureCandidate>>;
}

/**
 * Event bridge between a harness runtime and Ntox's cognitive layer.
 * It translates harness lifecycle events into beforeStep / afterTool / afterTurn,
 * and records procedure candidates. Verification stays in NtoxHarnessAuthority.
 */
export class NtoxHarnessBridge {
  readonly layer: NtoxCognitiveLayer;
  readonly procedureStore: ProcedureStore;
  private readonly config: NtoxHarnessConfig;
  private readonly eventLog?: EventLogWriter;
  private readonly runId: string;

  constructor(config: NtoxHarnessConfig = {}, services: NtoxHarnessServices = {}) {
    this.config = config;
    this.eventLog = services.eventLog;
    this.runId = services.runId ?? `harness_${Date.now().toString(36)}`;
    this.procedureStore = services.procedureStore ?? new ProcedureStore();
    this.layer = new NtoxCognitiveLayer(
      {
        cognitionEnabled: true,
        proceduresEnabled: config.enableProceduralMemory === true,
        playbookEnabled: config.playbookEnabled === true && services.playbookStore !== undefined,
        playbookHoldoutRatio: config.playbookHoldoutRatio,
        playbookFingerprint: config.playbookFingerprint,
        playbookMaxBullets: config.playbookMaxBullets,
        playbookCreditThreshold: config.playbookCreditThreshold,
      },
      {
        memory: services.memory ?? new MemoryStore(),
        theoryMemory: services.theoryMemory ?? new TheoryMemory(),
        mistakes: services.mistakes ?? new MistakeJournal(),
        skillRegistry: services.skillRegistry ?? new SkillRegistry(),
        procedureStore: this.procedureStore,
        playbookStore: services.playbookStore,
        eventLog: this.eventLog,
        runId: this.runId,
      },
    );
  }

  async preStep(input: PreStepInput) {
    return this.layer.beforeStep({
      deferPlaybookActivation: input.deferPlaybookActivation,
      sessionId: input.sessionId,
      turnId: input.turnId,
      userMessage: input.userMessage,
      embedding: input.embedding,
      embeddingModel: input.embeddingModel,
      workspace: this.config.workspaceRoot,
      ...(input.runId === undefined ? {} : { runId: input.runId }),
      ...(input.attribution === undefined ? {} : { attribution: input.attribution }),
      ...(input.policyDecision === undefined ? {} : { policyDecision: input.policyDecision }),
      ...(input.modelCallIds === undefined ? {} : { modelCallIds: input.modelCallIds }),
    });
  }

  async onToolResult(input: ToolResultInput): Promise<void> {
    await this.layer.afterTool({
      sessionId: input.sessionId,
      turnId: input.turnId,
      toolName: input.toolName,
      success: input.success,
      error: input.error,
      durationMs: input.durationMs,
      ...(input.runId === undefined ? {} : { runId: input.runId }),
      ...(input.attribution === undefined ? {} : { attribution: input.attribution }),
      ...(input.policyDecision === undefined ? {} : { policyDecision: input.policyDecision }),
      ...(input.modelCallIds === undefined ? {} : { modelCallIds: input.modelCallIds }),
    });
  }

  async onTurnEnd(input: TurnEndInput): Promise<TurnEndOutcome> {
    const learning = await this.layer.afterTurn({
      sessionId: input.sessionId,
      turnId: input.turnId,
      userMessage: input.userMessage,
      assistantResponse: input.assistantResponse,
      correction: input.correction,
      ...(input.runId === undefined ? {} : { runId: input.runId }),
      ...(input.attribution === undefined ? {} : { attribution: input.attribution }),
      ...(input.policyDecision === undefined ? {} : { policyDecision: input.policyDecision }),
      ...(input.modelCallIds === undefined ? {} : { modelCallIds: input.modelCallIds }),
    });

    if (this.config.enableProceduralMemory !== true || input.wasCorrection === true || input.falseSuccess === true) {
      return { learning };
    }

    const steps: ProcedureStep[] = (input.toolCalls ?? [])
      .filter((call) => call.success)
      .slice(0, this.config.maxCandidateSteps ?? 20)
      .map((call, index) => ({
        id: `step_${index + 1}`,
        description: `${call.name} ${JSON.stringify(call.args ?? {}).slice(0, 200)}`.trim(),
        tool: call.name,
        args:
          call.args && typeof call.args === "object" && !Array.isArray(call.args)
            ? (call.args as Record<string, unknown>)
            : {},
      }));

    const candidate = proposeProcedureCandidate({
      store: this.procedureStore,
      taskId: input.turnId,
      userMessage: input.userMessage,
      steps,
      learnedScope: this.config.workspaceRoot ?? process.cwd(),
    });
    try {
      this.eventLog?.append({
        runId: input.runId ?? this.runId,
        ...(input.turnId === undefined ? {} : { turnId: input.turnId }),
        kind: "procedureCandidate",
        payload: {
          sessionId: input.sessionId,
          proposed: candidate.proposed,
          procedureId: candidate.procedureId ?? null,
          reason: candidate.reason,
        },
        attribution: {
          ...emptyAttribution(),
          procedureIds: candidate.procedureId ? [candidate.procedureId] : [],
        },
      });
    } catch {
      // Recording must not break the harness turn; the missing event is visible
      // as a gap in the hash-chained log and is reported by verify().
    }
    return { learning, candidate };
  }
}
