import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { CreditVerdict, SealedReportLike } from "../../../dist/evaluation/index.js";
import type { EventLogReader } from "../../../dist/kernel/event-log.js";
import {
  applyPatches,
  baselineGenome,
  commitCandidate,
  ensureGenomeRoot,
  writeCandidate,
  type ActivationSpec,
  type CandidateLedger,
  type GenomeState,
  type MutableFile,
} from "./genome.js";
import { evidenceHash, signGenomeEvidence, verifyGenomeEvidence, type GenomeEvidence } from "./genome-authority.js";

/** Pathology labels never decide credit; they only key the archive. */
export interface FailureTrace {
  taskId: string;
  where: string;
  why: string;
  detail: string;
}

export interface Proposal {
  where: string;
  why: string;
  rationale: string;
  activation: ActivationSpec;
  patches: { target: MutableFile; op: "set" | "append"; content: string }[];
}

export interface Proposer {
  propose(failures: FailureTrace[], genome: GenomeState): Promise<Proposal[]> | Proposal[];
}

export interface EvaluationOutcome {
  verdict: CreditVerdict;
  sealedReport?: SealedReportLike;
  cost: { tokens: number; latencyMs: number };
}

export interface Evaluator {
  evaluate(candidateId: string, genome: GenomeState): Promise<EvaluationOutcome> | EvaluationOutcome;
}

export interface ArchiveCell {
  label: string;
  eliteId: string;
  score: number;
  verdict: CreditVerdict;
}

export interface EvolutionReport {
  runId: string;
  rounds: number;
  accepted: {
    id: string;
    where: string;
    why: string;
    signature: string;
    evidenceHash: string;
    sealedFreezeId: string;
    gates: CreditVerdict["gateResults"];
  }[];
  rejected: { id: string; reason: string }[];
  violations: string[];
  stagnation: { stalled: boolean; reason: string };
  archive: { label: string; eliteId: string; score: number }[];
  verdict: "accepted" | "null";
  reason: string;
}

export interface EvolutionOptions {
  root: string;
  rounds: number;
  evaluator: Evaluator;
  proposer?: Proposer;
  failures: FailureTrace[];
  keyDir?: string;
  /** Off by default: production runs commit each candidate on its own git branch. */
  gitEnabled?: boolean;
  onViolation?: (detail: string) => void;
}

function cell(where: string, why: string): string {
  return `${where}×${why}`;
}

function classify(error: string): string {
  if (/enoent|no such file|not found/i.test(error)) return "missing-context";
  if (/permission|denied|eperm|eacces|policy/i.test(error)) return "policy-boundary";
  if (/timeout|timed out|aborted/i.test(error)) return "latency";
  if (/test|assert|expect|failed/i.test(error)) return "verification";
  return "unknown";
}

/** Read failure traces from the durable log; labels are advisory only. */
export function diagnose(reader: EventLogReader, runId: string): FailureTrace[] {
  const traces: FailureTrace[] = [];
  const seen = new Set<string>();
  for (const event of reader.events(0)) {
    if (event.runId !== runId) continue;
    if (event.kind === "afterTool" && event.payload.success === false) {
      const where = typeof event.payload.toolName === "string" ? event.payload.toolName : "tool";
      const detail = String(event.payload.error ?? "tool failed");
      const why = classify(detail);
      const key = `${event.turnId ?? ""}:${where}:${why}`;
      if (seen.has(key)) continue;
      seen.add(key);
      traces.push({ taskId: event.turnId ?? runId, where, why, detail });
    }
    if (event.kind === "afterTurn") {
      const review = event.payload.review;
      const gaps =
        review && typeof review === "object" && Array.isArray((review as { gaps?: unknown }).gaps)
          ? ((review as { gaps: unknown[] }).gaps)
          : [];
      for (const gap of gaps) {
        const detail = String(gap);
        const key = `${event.turnId ?? ""}:prompt:review-gap:${detail}`;
        if (seen.has(key)) continue;
        seen.add(key);
        traces.push({ taskId: event.turnId ?? runId, where: "prompt", why: "review-gap", detail });
      }
    }
  }
  return traces;
}

/** Deterministic template proposer. It proposes only; the evaluator decides. */
export function templateProposer(): Proposer {
  return {
    propose(failures, genome) {
      const seen = new Set<string>();
      const proposals: Proposal[] = [];
      for (const failure of failures) {
        const label = cell(failure.where, failure.why);
        if (seen.has(label) || proposals.length >= 3) continue;
        seen.add(label);
        const id = `patch-${genome.id.slice(0, 6)}-${proposals.length + 1}`;
        proposals.push({
          where: failure.where,
          why: failure.why,
          rationale: `minimal env-gated guidance for ${label}`,
          activation: { envVar: "NTOX_GENOME_ENABLE", value: id },
          patches: [
            {
              target: "prompt.txt",
              op: "append",
              content: `\n## Diagnosed ${label}\n${failure.detail.slice(0, 160)}\n`,
            },
          ],
        });
      }
      return proposals;
    },
  };
}

/** Cross-cell recombination: combine the first patch of two different elites. */
export function recombine(a: Proposal, b: Proposal): Proposal {
  return {
    where: "recombination",
    why: `${a.where}×${a.why}+${b.where}×${b.why}`,
    rationale: `cross-cell recombination of ${a.rationale} and ${b.rationale}`,
    activation: { envVar: "NTOX_GENOME_ENABLE", value: `recomb-${a.where}-${b.where}` },
    patches: [
      {
        target: "prompt.txt",
        op: "append",
        content: `${a.patches[0]?.content ?? ""}${b.patches[0]?.content ?? ""}`.slice(0, 600),
      },
    ],
  };
}

function score(verdict: CreditVerdict): number {
  return verdict.failureTaskGain ?? 0;
}

export async function runEvolution(options: EvolutionOptions): Promise<EvolutionReport> {
  ensureGenomeRoot(options.root);
  const runId = `evo-${Date.now().toString(36)}`;
  const violations: string[] = [];
  const violationLog = join(options.root, "invariant-violations.jsonl");
  const onViolation = (detail: string): void => {
    violations.push(detail);
    options.onViolation?.(detail);
    mkdirSync(options.root, { recursive: true });
    appendFileSync(violationLog, `${JSON.stringify({ at: new Date().toISOString(), runId, detail })}\n`, "utf8");
  };

  const proposer = options.proposer ?? templateProposer();
  const archive = new Map<string, ArchiveCell>();
  const archivedProposals = new Map<string, Proposal>();
  const accepted: EvolutionReport["accepted"] = [];
  const rejected: EvolutionReport["rejected"] = [];
  let current = baselineGenome();
  let stagnation: EvolutionReport["stagnation"] = { stalled: false, reason: "not evaluated" };

  for (let round = 1; round <= Math.max(1, options.rounds); round++) {
    const proposals = (await proposer.propose(options.failures, current)).slice(0, 4);
    if (archivedProposals.size >= 2) {
      const elites = [...archivedProposals.values()];
      proposals.push(recombine(elites[0], elites[1]));
    }
    proposals.splice(4);

    const beforeCells = new Set(archive.keys());
    let acceptedThisRound = 0;
    for (const proposal of proposals) {
      let state: GenomeState;
      try {
        state = applyPatches(current, proposal.patches, onViolation);
      } catch (error) {
        rejected.push({ id: "violation", reason: error instanceof Error ? error.message : String(error) });
        continue;
      }
      const outcome = await options.evaluator.evaluate(state.id, state);
      const verdict = outcome.verdict;
      if (!verdict.adopted) {
        rejected.push({ id: state.id, reason: verdict.reason });
        continue;
      }
      if (!outcome.sealedReport || verdict.sealedChecked === false) {
        rejected.push({ id: state.id, reason: "accepted without a sealed-test result; promotion refused" });
        continue;
      }
      const evidence: GenomeEvidence = {
        candidateId: state.id,
        parent: state.parent,
        contentHash: state.id,
        verdictRunId: verdict.runId,
        pairedZ: verdict.pairedZ,
        failureTaskGain: verdict.failureTaskGain,
        retainedTaskDrift: verdict.retainedTaskDrift,
        admissionMargin: verdict.admissionMargin,
        sealedFreezeId: outcome.sealedReport.freezeId,
        gateResults: verdict.gateResults,
      };
      const signature = signGenomeEvidence(evidence, options.keyDir);
      if (!verifyGenomeEvidence(evidence, signature, options.keyDir)) {
        rejected.push({ id: state.id, reason: "genome evidence signature failed verification" });
        continue;
      }
      const ledger: CandidateLedger = {
        id: state.id,
        parent: state.parent,
        where: proposal.where,
        why: proposal.why,
        touched: proposal.patches.map((patch) => patch.target),
        activation: proposal.activation,
        gates: [
          `validity=${verdict.gateResults.validity}`,
          `activation=${verdict.gateResults.activation}`,
          `significance=${verdict.gateResults.significance}`,
        ],
        cost: outcome.cost,
        createdAt: new Date().toISOString(),
      };
      writeCandidate(options.root, state, ledger);
      if (options.gitEnabled) {
        const committed = commitCandidate(options.root, state.id);
        if (!committed.ok) {
          rejected.push({ id: state.id, reason: `git tracking failed: ${committed.reason}` });
          continue;
        }
        writeCandidate(options.root, state, { ...ledger, gitCommit: committed.commit });
      }
      const label = cell(proposal.where, proposal.why);
      const existing = archive.get(label);
      if (!existing || score(verdict) > existing.score) {
        archive.set(label, { label, eliteId: state.id, score: score(verdict), verdict });
        archivedProposals.set(label, proposal);
      }
      accepted.push({
        id: state.id,
        where: proposal.where,
        why: proposal.why,
        signature,
        evidenceHash: evidenceHash(evidence),
        sealedFreezeId: outcome.sealedReport.freezeId,
        gates: verdict.gateResults,
      });
      acceptedThisRound++;
      current = state;
    }

    if (acceptedThisRound === 0) {
      const newCells = proposals.filter((proposal) => !beforeCells.has(cell(proposal.where, proposal.why)));
      stagnation = newCells.length === 0
        ? { stalled: true, reason: `round ${round}: reachability exhausted, all proposed cells already archived without improvement` }
        : { stalled: false, reason: `round ${round}: validation insufficient; ${rejected.length} rejection(s) recorded` };
      if (stagnation.stalled) break;
    } else {
      stagnation = { stalled: false, reason: `round ${round}: ${acceptedThisRound} candidate(s) credited` };
    }
  }

  const verdictLabel: EvolutionReport["verdict"] = accepted.length > 0 ? "accepted" : "null";
  return {
    runId,
    rounds: options.rounds,
    accepted,
    rejected,
    violations,
    stagnation,
    archive: [...archive.values()].map(({ label, eliteId, score: eliteScore }) => ({ label, eliteId, score: eliteScore })),
    verdict: verdictLabel,
    reason:
      verdictLabel === "null"
        ? "null: no candidate passed the Two-Gate rule within the pre-registered round budget; thresholds were not lowered"
        : `accepted ${accepted.length} candidate(s) under signed, reversible promotion`,
  };
}
