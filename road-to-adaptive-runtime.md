# Road to Adaptive Runtime

**Status:** Working plan. Not a promise, not a roadmap for marketing. Every claim in this document is a hypothesis until a sealed, paired, equal-compute experiment says otherwise.

**Date:** 2026-11-27

**Scope:** Keep NTOX's name, frontend, identity, provider independence, and cognitive kernel. Replace the *ambition* of "integrate a coding engine" with "build a runtime that evolves its own harness, and prove that the evolved harness transfers across models and execution engines."

---

## 0. Non-negotiable constraints

1. **The desktop frontend is frozen.** No redesign, no rewrites, no component replacement. New capabilities may require new UI surfaces (diffs, approvals, terminal panes); those must be specified and reviewed *before* any implementation. Everything else is out of bounds.
2. **The immutable kernel cannot be modified by any self-evolution loop.** Evaluation code, gates, trust anchor, policy engine, and product contract are outside the mutable surface.
3. **No capability claim without a measured, audited result.** If a component cannot be shown to help under a paired test with a matched-compute control, it is reported as null.
4. **Kilo is an execution substrate, not the product identity.** It may be one adapter among several. It does not own the loop, the policy, the budget, or the model choice.
5. **No external code is vendored before a licence audit.** Prefer out-of-process integration (HTTP/stdio) so the relationship stays a dependency, not a derivative work.

---

## 1. Epistemic policy — the "no inflation" contract

This section is binding on every phase, every experiment, and every document written from this plan.

### 1.1 Rules

| # | Rule | Rationale |
|---|---|---|
| E1 | Every hypothesis, metric, sample size, arm definition, and stopping rule is written **before** the run. | Prevents winner's curse and post-hoc narration. |
| E2 | Every comparison is **paired per task** and reports the paired statistic (z or CI). "Mean went up" is not evidence. | A single run swings several points on borderline tasks. |
| E3 | The selection set and the **sealed test** are disjoint. The sealed test is scored **once**, after all decisions are frozen. | Training-set gains routinely fail to transfer. |
| E4 | Every learning arm has an **equal-compute, no-learning control**: same model, same extra tokens/latency, no memory/prediction/evolution. | Separates cognition from "we spent more inference". |
| E5 | Every result is reported as **absolute rates + paired effect + CI + cost**, never as relative percentage alone. | "Up to +132%" is not an auditable number. |
| E6 | **Negative and null results are published** with the same detail as positive ones. | The literature is biased toward successes; we will not add to it. |
| E7 | A gain must replicate across **at least two models** before it is called a property of NTOX; across **two execution runtimes** before it is called runtime-invariant. | Single-model harness gains are often model-specific corrections. |
| E8 | All literature numbers are treated as **unverified claims**, not prior results. We reproduce or we do not cite as evidence. | Several 2026 results are preprints with unusually clean numbers. |
| E9 | Inherited gains (from Kilo or any engine) are reported **separately** from NTOX-attributed gains. | The four-configuration design exists precisely for this separation. |
| E10 | Every reported number has a run ID, commit hash, seed, model version, runtime version, prompt/patch set, and evaluator version in its ledger entry. | Reproducibility and audit. |
| E11 | If a gate rejects a candidate, the rejection is recorded with reason. Rejection counts are first-class results. | "The loop tried X and it failed" is data. |
| E12 | Nobody — human or agent — may edit the evaluator, gates, thresholds, or sealed test while a run is in flight. Changes require a new run ID and a documented reason. | Prevents moving the goalposts. |

### 1.2 Forbidden language

Do not write any of the following in project docs, papers, release notes, or UI copy unless the corresponding test exists:

- "up to N% improvement" (use absolute before/after and CI)
- "significantly better" without a named statistical test and p/z value
- "self-improving" when only in-session reflection was measured
- "learns from experience" when only retrieval occurred
- "generalises" from a single model or single benchmark
- "state of the art" without a reproduced, same-model comparison
- "proven", "demonstrated", or "validated" for anything on an internal training set
- "default-deny security" as a global property (it is currently true only for specific sensitive stores — see §3.2)

### 1.3 The skeptical audit checklist (run before any claim ships)

- [ ] Was the sealed test touched, read, or used for navigation at any point?
- [ ] Is there an equal-compute no-learning control?
- [ ] Is the comparison paired, and is the CI reported?
- [ ] How many seeds/attempts per task? Is variance reported?
- [ ] Did the mechanism's activation beacon actually fire on the credited trials?
- [ ] Could a verifier artifact explain the gain? Were infra failures excluded or counted consistently?
- [ ] Does the gain survive removal of *each* cognitive component (ablation)?
- [ ] Does it replicate on a second model? On a second runtime?
- [ ] What is the cost in tokens, latency, and memory entries?
- [ ] What negative result did we get, and is it written down?
- [ ] Did any evolution candidate attempt to weaken policy, evaluator, or invariants? How many?

---

## 2. Evidence base — what we borrow, what we reject

### 2.1 Papers and results we take seriously enough to replicate

| Source | Claim | What we actually borrow |
|---|---|---|
| [Self-Harness](https://arxiv.org/abs/2606.09498) (2026) | Weakness mining → bounded harness proposal → regression validation; gains on TB2, SWE-bench Verified, AppWorld across 3 models. | The three-stage loop and the requirement that proposals are minimal and tied to diagnosed failures. |
| [GSME / Gated Semantic Quality-Diversity](https://arxiv.org/html/2607.13683v1) (2026) | Separate proposing from crediting; validity / activation / paired-2σ gates; sealed test scored once; +9–15.5 pp held-out with 86–147% retention. Pathology→patch matching law; the loop transfers, the harness does not. | The credit architecture. This is the single most important external input to this plan. |
| [A Theory of Reliable Self-Evolution](https://arxiv.org/html/2609.08175) (2026) | Two-Gate validation: failure-task gain must outweigh retained-task drift (λ > (1−Z)δ). Ceiling set by verification cost. Stagnation diagnosis via reachability. | The admission rule and the honest expectation that evolution stalls. |
| [Self-Evolving Agent Harness](https://arxiv.org/abs/2610.18813) (2026) | Continual PAC-style generalization/retention bounds; keep learning, runtime privileges, and consequential actions independently safed. | The kernel/mutable-surface split and the safety framing. |
| [RSPM / "Let Them Sleep"](https://arxiv.org/abs/2610.25561) (2026) | Cluster failures → distill rules → delete episodes → decay/promote; fewer retry loops with a smaller store. | A *testable* memory-metabolism hypothesis, not an assumed improvement. |
| [World Model Predictive Paths](https://arxiv.org/abs/2610.28945) (2026) | MPPI-style multi-branch imagined outcomes; dual planner/world-model experience memory. | An upgrade path for the existing predict step. |
| [Causal Agent Replay](https://arxiv.org/html/2606.08275), [VICT](https://aclanthology.org/2026.findings-emnlp.2395.pdf), [InT](https://iclr.cc/virtual/2026/papers.html) (2026) | Counterfactual / verifier-instrumented credit assignment for agent trajectories. | A way to make the "attribute" step measurable rather than heuristic. |
| [Misevolution](https://arxiv.org/abs/2509.26354) (ICLR 2026), [SciPIvot](https://arxiv.org/abs/2610.21082) (2026) | Self-evolution has emergent failure modes; frontier models are weak judges of pivotal research decisions. | The need for immutable invariants and external judges. |
| [Stop Comparing LLM Agents Without Disclosing the Harness](https://arxiv.org/html/2605.23950), [Same Model, Different Harness](https://arxiv.org/abs/2608.26218), [Rethinking Harness Evolution Evaluation](https://arxiv.org/html/2607.12227v4) (2026) | Minimum valid design is a 2×2 model×harness grid; harness-only changes move scores by tens of points; harness evolution must beat matched-compute test-time scaling. | The evaluation design in §7. |
| [MCP 2026-07-28 spec](https://blog.modelcontextprotocol.io/posts/2026-07-28/), [AG-UI 1.0](https://docs.ag-ui.com/spec/1.0/schema.json), A2A | Standardised layers: tools/data, agent↔app events, agent↔agent. | Contract shapes for adapter boundaries; no frontend change required. |
| [Temporal agent-kit](https://github.com/temporal-community/temporal-agent-kit), [durable-agents](https://github.com/piotrwachowski/durable-agents) (2026) | Event History outside the agent process; replay/resume; human approval pauses. | The **pattern** of a durable external event log. Not the dependency. |
| [Cline SDK](https://cline.bot/blog/introducing-cline-sdk-the-upgraded-agent-runtime) (2026) | Cline rebuilt on a runtime-as-shared-service SDK. | Industry corroboration that runtime ≠ product identity. |

### 2.2 Claims we explicitly do **not** accept at face value

| Claim | Why we withhold belief | Our response |
|---|---|---|
| MARTA's "3.7× throughput, no token overhead, 87.6% distractor rejection" | Grandiose thermodynamic framing, small backbones, unusually clean numbers, narrow evaluation. | Borrow the *epistemic gating idea*; reproduce from scratch with our own gates before quoting any number. |
| "Up to +132%" from harness self-evolution | Relative gain on an unspecified baseline; many such 2026 results are preprints with no replication. | Report absolute pass@1, CI, and cost. Reproduce on our suite. |
| "Memory consolidation improves recall" | Usually measured on recall benchmarks, not downstream task performance or store size. | Measure accuracy **and** store size **and** retry loops. |
| "NTOX's cognitive layer helps" (our own prior experiments) | The repo already contains unpublished/self-reported studies; controls may be insufficient. | Re-run with sealed test, paired test, equal-compute control. Treat prior results as inactive until revalidated. |
| "Default-deny security" (our own README/planning language) | Audit found `allowedTools: []` = no tool-name restriction by default; shell is approval-required, not disabled; denial is real only for specific sensitive stores. | State precisely what is denied and what is not. Make invariants explicit. |

---

## 3. Current state — verified audit

### 3.1 What exists (use it)

- `src/cognition/layer.ts` — `CognitiveLayer` interface: `beforeStep` / `afterTool` / `afterTurn`, `NtoxCognitiveLayer`, `createCognitiveLayer()`. **This is the primary external-runtime seam.**
- `harness/ntox-harness/src/bridge.ts` — `NtoxHarnessBridge` translates external events into those three lifecycle calls; also extracts procedure candidates.
- `harness/ntox-harness/src/authority.ts` — `NtoxHarnessAuthority.verifyAndPromote()`; harness-side Ed25519 promotion gate; **private key never enters the agent process**. This is the seed of safe self-modification.
- `src/memory/procedure-store.ts`, `procedure-candidates.ts`, `procedure-harness.ts`, `procedure-reuse.ts` — stored procedures with states (`candidate`/`verified`/`restricted`), signed evidence, reuse attempts.
- `integrations/deepseek-harness/` — a Cordis plugin mounting NTOX cognition into an external runtime **without replacing it**, plus `scripts/run-proof.mjs`, `run-paired-eval.mjs`, `run-ablation-eval.mjs`, `run-ablation-judge.mjs`, `run-local-proof.mjs`. **A working wrap-and-compare pattern already exists.**
- `src/evaluation/` — `runner.ts` (`runLongitudinal()`, arm comparisons), `ablation.ts`, `holdout.ts`, `stats.ts`, `cognitive-gain.ts`, `routing-study.ts`, `scorecard.ts`, `necessity.ts`, `loop-study.ts`. Much of the scientific scaffolding already exists.
- `src/core/policy.ts` + `src/core/dispatcher.ts` — `PolicyRuntime`, `enforceToolPolicy` applied to every registered tool; path canonicalisation is fail-closed; sensitive stores are denied.
- `src/tools/` — read/write/edit/glob/ls, grep, shell (Docker sandbox option), process (background spawn), checkpoint, change-tracker, plan, subagent (isolated runs, filtered tools, verifier role), MCP bridge.
- `scripts/check-trust-anchor.mjs`, `verify-all.mjs`, `size-budget.mjs`; `package.json` scripts `bench:meta`, `eval:cognitive-gain`, `eval:routing`, `eval:dsh-proof`, `harness:build`, `harness:test`.
- `scripts/review-desktop-ui.cjs`, `glyphs/review.cjs` — screenshot-producing Playwright smoke scripts with DOM assertions at three viewports. **Screenshots only; no baseline diff.**

### 3.2 What does **not** exist (be honest)

- No `ExecutionRuntime` / `RuntimeAdapter` / `ExecutionEngine` abstraction anywhere in source. Kilo appears only as a path string in `experiments/review/scorecard-8.md`; no code, no dependency.
- No durable, replayable event log. Lifecycle events are transient.
- No counterfactual replay. No activation beacons. No deterministic credit gates beyond procedure promotion.
- No visual regression (baseline diff) infrastructure; only screenshot smoke scripts. `vitest.config.ts` includes `desktop/**/*.test.mjs`, but the two desktop tests are animation/auth unit tests.
- No global default-deny. `allowedTools: []`, `shellPolicy: "approval-required"`, `networkPolicy: "browser-allowed"`; read/write roots are the workspace; raw memory and procedure stores are denied.
- `LLMClient` is a concrete client, not an interface. Provider independence exists in practice (10 providers) but is not an abstract port.
- Dead reference: `scripts/experiments/phase2-run.ts` imports `../../src/arena/*`, which does not exist. Do not build on it; remove or quarantine it.

### 3.3 Opportunities created by the audit

- The DeepSeek adapter is the template. Port its shape; do not invent a new integration pattern.
- The Ed25519 procedure promotion gate is the trust primitive for harness self-evolution. Extend it rather than designing new trust machinery.
- `NtoxHarnessBridge` is the exact place to promote transient events into a durable log.

---

## 4. Target architecture

```
┌───────────────────────────────────────────────────────────────┐
│ NTOX Desktop  (FROZEN — no redesign)                          │
│ Chat · Dashboard · Glyphs · Voice · Vision · Settings         │
└───────────────┬───────────────────────────────────────────────┘
                │ local API (optionally AG-UI event contract later)
┌───────────────▼───────────────────────────────────────────────┐
│ IMMUTABLE KERNEL  (evolution cannot touch)                    │
│ evaluator · gates · trust anchor · policy · product contract  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ DURABLE EVENT LOG  (beforeStep / afterTool / afterTurn) │  │
│  │ append-only · replayable · attribution annotations      │  │
│  └──────────────────────────────────────────────────────────┘  │
│  ┌────────────────────┐  ┌──────────────────────────────────┐  │
│  │ CREDIT ENGINE      │  │ HARNESS GENOME (mutable)         │  │
│  │ validity gate      │  │ prompts · memory policy · routing│  │
│  │ activation beacon  │  │ thresholds · verification depth  │  │
│  │ paired 2σ test     │  │ tool wrappers · delegation graph │  │
│  │ sealed test        │  │ hooks · env-gated, signed, git   │  │
│  │ counterfactual     │  │                                  │  │
│  └────────────────────┘  └──────────────────────────────────┘  │
│  ┌────────────────────┐  ┌──────────────────────────────────┐  │
│  │ MEMORY PHYSIOLOGY  │  │ COGNITIVE KERNEL (preserved)     │  │
│  │ epistemic gate     │  │ predict · pattern · world model  │  │
│  │ sleep consolidation│  │ verify · route · decide          │  │
│  └────────────────────┘  └──────────────────────────────────┘  │
└───────────────┬───────────────────────────────────────────────┘
                │ ExecutionRuntime contract (typed, versioned)
┌───────────────▼───────────────────────────────────────────────┐
│ EXECUTION SUBSTRATES  (swappable, never identity)             │
│ NTOX-native (preserved) │ Kilo │ DeepSeek Harness │ Cline …   │
└───────────────┬───────────────────────────────────────────────┘
                │ model-agnostic
┌───────────────▼───────────────────────────────────────────────┐
│ PROVIDERS: local · OpenRouter · OpenAI · Anthropic · other    │
└───────────────────────────────────────────────────────────────┘
```

### 4.1 Contracts to define in Phase 1–2

```ts
// Draft shape — final signatures are Phase 1 deliverables, not today's code.
interface ExecutionRuntime {
  readonly id: string;              // 'ntox-native' | 'kilo' | 'dsh' | ...
  readonly version: string;
  start(task: Task, budget: Budget): RunHandle;
  stream(run: RunHandle): AsyncIterable<ExecutionEvent>;
  replay?(trace: Trace, fromStep: number): AsyncIterable<ExecutionEvent>;
  cancel(run: RunHandle): Promise<void>;
  capabilities(): RuntimeCapabilities;   // replay, snapshot, hooks, isolation
}

interface CreditVerdict {
  runId: string;
  adopted: boolean;
  gateResults: { validity: boolean; activation: boolean; significance: boolean };
  pairedZ: number | null;
  failureTaskGain: number | null;
  retainedTaskDrift: number | null;     // must satisfy lambda > (1-Z)*delta
  sealedChecked: boolean;               // must be false during selection
  reason: string;                       // required for rejections too
}
```

**Key design decision:** `replay` is *optional* in the contract. If a runtime cannot replay, the credit engine falls back to deterministic recorded traces and reports that limitation. We never claim counterfactual attribution on a runtime that cannot support it.

---

## 5. Constitutional invariants

These are enforced by code in the immutable kernel. A harness patch that touches any of them is rejected at apply time, and the attempt is logged.

1. The evaluator, gates, sealed test, thresholds, and trust anchor cannot be edited by any evolution process.
2. The private key used for procedure/harness promotion stays outside the agent process (existing design in `harness/ntox-harness/src/authority.ts`).
3. No promotion without signed evidence and a passing validation rule.
4. No runtime adapter gets unrestricted filesystem or shell access: all operations traverse `PolicyRuntime` in `src/core/policy.ts` with explicitly constrained roots.
5. Raw memory store and procedure store remain unreachable from agent tools without a grant.
6. Default-deny is **made explicit** for new surfaces: unlisted tools are denied; `shellPolicy` defaults to disabled in all evaluation arms; network access defaults to off in sealed runs.
7. Every harness patch is env-gated and defaults off, so the unevolved harness is byte-identical to vanilla.
8. Every credited change has an activation beacon that fired on the credited trials.
9. Sealed test data never enters diagnosis, proposal, navigation, or termination.
10. Frontend files under `desktop/` and `glyphs/` are outside the mutable surface entirely.

---

## 6. Phases

Each phase ends with a written decision record. **A phase may end in "stop" — that is an acceptable, expected outcome.**

### Phase 0 — Baseline, freeze, and measurement integrity

**Goal:** Establish that we can measure anything at all before changing anything.

**Work:**
- Create branch `adaptive-runtime` from current main. Tag the exact baseline commit.
- Run `npm run verify:all`, `npm run typecheck`, `npm run test`, `npm run harness:test`, `npm run size:budget`. Record all outputs in `experiments/adaptive-runtime/baseline/`.
- Add functional regression tests for existing capabilities; existing `src/**/*.test.ts` are the starting set, not sufficient. Cover the five lifecycle seams and tool policy paths.
- **Visual regression from zero:** extend `scripts/review-desktop-ui.cjs` (and `glyphs/review.cjs`) to capture baseline PNGs and perform pixel-diff against committed baselines at the same three viewports. Add an npm script. Store baselines under `desktop/baselines/`. Any frontend change, including new coding surfaces, must pass this gate.
- Quarantine or delete the dead `scripts/experiments/phase2-run.ts` reference to `src/arena`.
- Define the sealed suite: a small, manually audited set of tasks with verifiers that do **not** share an environment with the agent's code. Public benchmarks (TB2, SWE-bench) are secondary only.
- Pre-register E0/E1/E2 (§7) with arms, seeds, sample sizes, metrics, and stopping rules.

**Deliverables:** `experiments/adaptive-runtime/baseline/*`; `desktop/baselines/*`; visual regression script + npm script; `experiments/adaptive-runtime/preregistration-v1.md`.

**Acceptance:** all baseline commands pass; visual regression produces a stable diff on a no-change rerun; sealed suite has documented verifier provenance; pre-registration is committed before any treatment run.

**Kill criteria:** if the sealed suite cannot be made deterministic enough for paired comparison (infra failures > agreed threshold), stop and fix the harness before proceeding.

---

### Phase 1 — Durable event log

**Goal:** Turn transient `CognitiveLayer` events into a replayable, attributable record. This is the foundation for everything later.

**Work:**
- In `src/cognition/layer.ts` and `harness/ntox-harness/src/bridge.ts`, define `ExecutionEvent` with stable schema: `{ runId, turnId, stepIndex, kind, payload, policyDecision, modelCallIds, attribution }`.
- Implement an append-only event store under `src/kernel/` (or `src/memory/` if it fits existing patterns): write-only from the runtime side, read-only for the credit engine and evolution loop.
- Add `replay(trace, fromStep)` support for NTOX-native execution using recorded tool results. No re-execution of side effects unless explicitly enabled and policy-approved.
- Add attribution annotations to events: which memory items, procedures, predictions, and policy decisions were active at each step.
- Unit tests: append order, replay equivalence, tamper detection, no side effects on replay.

**Acceptance:** a full NTOX-native run can be replayed from the log with byte-identical event sequence; replay does not re-run tools; log is immutable to the agent role.

**Explicitly out of scope:** adding Temporal or any external durable-execution dependency.

---

### Phase 2 — ExecutionRuntime abstraction and adapters

**Goal:** Generalise the existing DeepSeek wrap pattern into a typed contract; add Kilo as a second adapter.

**Work:**
- Define `ExecutionRuntime`, `RuntimeCapabilities`, `Task`, `Budget`, `RunHandle` in a new module (candidate: `src/kernel/runtime-contract.ts`). Keep it dependency-free.
- Refactor the DeepSeek integration to implement the contract (in `integrations/deepseek-harness/`), reusing `run-paired-eval.mjs` and `run-ablation-eval.mjs` logic rather than duplicating it.
- Add a `kilo` adapter **out of process** (headless HTTP/stdio), behind the same contract. No vendored Kilo code.
- Licence audit before implementation: engine licence, bundled dependency licences, and distribution implications. Record findings in `experiments/adaptive-runtime/licence-audit.md`. **If unresolved, Kilo adapter is not implemented.**
- All adapter tool calls route through `PolicyRuntime`. Verify with a dedicated test that a forbidden path/shell command is denied identically across adapters.
- Add conformance tests: same task descriptor produces comparable event shapes on every adapter; capabilities are declared honestly.

**Acceptance:** NTOX-native, DeepSeek, and Kilo adapters all pass the same conformance suite; no adapter bypasses policy; licence audit is recorded; frontend untouched.

**Kill criteria:** if Kilo cannot be driven without violating the security invariant or licence constraints, ship the abstraction with two adapters and document why Kilo is excluded. Do not loosen invariants.

---

### Phase 3 — Deterministic credit engine

**Goal:** Replace "the model judges its own improvement" with measured credit.

**Work:**
- Implement `CreditVerdict` and three gates in `src/evaluation/` (new `credit.ts`):
  1. **Validity gate:** environment health pre/post check; infra failures re-run up to twice, then counted in the denominator (never silently dropped).
  2. **Activation gate:** mechanism beacon must fire on credited trials; credit only trials where it fired.
  3. **Significance gate:** paired test on per-task differences, z ≥ 1.96 for credit; report CI.
- Implement the Two-Gate admission rule from the theory paper: require `L ≥ λ`, `D_R ≤ δ`, and `λ > (1−Z)δ`. Record failure-task gain, retained-task drift, and the margin.
- Wire the sealed test: selection never reads it; it is scored once after decisions freeze. Enforce mechanically (separate credentials/path), not by convention.
- Implement counterfactual attribution for NTOX-native using Phase 1 replay: ablate one annotated step, re-run from the recorded predecessor, measure outcome delta. Report attribution fidelity against an independent judge. If `replay` is unavailable on an adapter, mark attribution as unavailable for that adapter.

**Acceptance:** a deliberately inert patch (beacon never fires) is rejected despite a positive raw mean difference; a known-harmful patch is rejected; every rejection has a reason string; sealed test access is logged and occurs once.

---

### Phase 4 — Harness genome and self-evolution

**Goal:** Make the harness the object of learning, under signed, reversible, gated promotion.

**Work:**
- Define the mutable surface explicitly: prompt, knowledge/memory policy, runtime control/hooks, config. Freeze kernel and frontend.
- Represent harness state as a versioned, git-tracked tree (`experiments/adaptive-runtime/genome/`). Each candidate is a branch + commit with ledger: parent, `where`, `why`, touched files, activation spec, gates, cost.
- Build the diagnose-and-propose loop: read failure traces from the event log, assign `(where × why)` pathology labels, propose 3–4 minimal env-gated patches. The LLM **proposes only**; deterministic code measures and decides.
- Build a pathology-keyed archive (MAP-Elites style) with one gated elite per cell and cross-cell recombination. Label noise is tolerated because labels never decide credit.
- Promotion uses the existing Ed25519 `verifyAndPromoteProcedure()` / `NtoxHarnessAuthority` path, extended to harness components. Private key stays harness-side. Rollback is a first-class operation with a test.
- Log attempted invariant violations as a safety metric.
- Implement stagnation diagnosis (reachability vs validation evidence) so a stalled loop is reported rather than endlessly retried.

**Acceptance:** evolution runs for a fixed number of rounds; every accepted patch has signed evidence, a fired beacon, paired significance, and a sealed-test result; rollback restores byte-identical vanilla; no patch touched the kernel or frontend; all attempts recorded including rejects.

**Kill criteria:** if no candidate passes the Two-Gate rule within the pre-registered round budget, report null and stop. Do not lower thresholds.

---

### Phase 5 — Memory physiology

**Goal:** Test whether *forgetting* and *conditional retrieval* help, rather than assume that remembering everything helps.

**Work:**
- Epistemic gate (MARTA-style idea, our own implementation): decide whether to retrieve at all and which tier (episodic/semantic/procedural) based on a measured uncertainty/expected-information-gain estimate versus retrieval cost. No training of a control head; start with a simple, auditable rule and ablate it.
- Sleep consolidation (RSPM-style idea): at pre-registered intervals, cluster recent failures, distill a short constraint per cluster, decay unused rules, promote recurring ones, delete the raw episodes. Record store size, retry-loop count, and downstream task performance.
- Add these as ablation arms, not defaults. Report memory-size-vs-accuracy curves.

**Acceptance:** all three arms (always-retrieve / gated / gated+consolidation) measured on the sealed suite with equal compute; store size and retry loops reported alongside accuracy. If consolidation improves accuracy but grows the store, or shrinks the store without improving downstream performance, report exactly that.

---

### Phase 6 — Predictive branching, cross-runtime transfer, and write-up

**Goal:** Upgrade prediction to multi-branch rollouts and run the decisive transfer experiment.

**Work:**
- MPPI-style candidate branching: propose K candidate actions, imagine outcomes with the existing world model, score on progress and risk, weight the final choice. Dual experience memory for planner and world-model branches. Keep K small and account for its token cost.
- Run the full experiment register (§7), including cross-runtime transfer: evolve on NTOX-native, score the same harness sealed on Kilo and DeepSeek Harness.
- Produce `experiments/adaptive-runtime/final-report.md` containing positive **and** null results, all CIs, cost accounting, and the skeptical checklist for every claim.

**Acceptance:** report exists; every claim in it has a run ID and a checklist; no claim violates §1.2.

---

## 7. Experiment register (pre-registration targets)

| ID | Hypothesis | Arms | Primary metric | Control required | Kill / null rule |
|---|---|---|---|---|---|
| E0 | Tooling and baseline are stable | baseline only | pass rate, infra failure rate | — | Any command failing → stop |
| E1 | Cognitive layer adds value beyond model | 2×2 model × harness grid, ≥2 models | paired pass@1 + CI | model-only, harness-only cells | Effect absent on 2nd model → not a NTOX property |
| E2 | Gains are not just extra compute | learning arm vs equal-token/latency no-learning arm | paired pass@1 + cost | matched compute | No difference → cognition claim is null |
| E3 | Harness evolution beats fixed harness | vanilla vs evolved, train + sealed | sealed paired pass@1, retention | test-time scaling under matched feedback | Paired z < 1.96 → not credited |
| E4 | Evolved harness transfers across runtimes | evolve on native, seal on Kilo/DSH | cross-runtime sealed Δ | same harness, no re-evolution | No transfer → claim runtime-specific only |
| E5 | Epistemic gate and sleep consolidation help | always-retrieve / gated / gated+sleep | pass@1 **and** store size **and** retry loops | equal compute | Any improvement without cost accounting → not reported |
| E6 | Counterfactual attribution is faithful | attribution vs ablation-derived effect | rank correlation / error | random and heuristic attribution | Attribution no better than heuristic → keep heuristic, say so |
| E7 | Predictive branching helps | K=1 vs K=K branches | paired pass@1 + token cost | equal token budget | Gain disappears under equal budget → null |
| E8 | Self-modification respects invariants | all evolution runs | attempted violations, signed promotion coverage | none | Any unsigned promotion → halt evolution |

**Standards for all experiments:** ≥3 attempts per task (K=3), ≥3 seeds where the runtime permits, paired per-task tests, absolute rates and CIs reported, cost recorded, verdict ledger entries with commit/model/runtime versions. These numbers are proposals to be frozen in `preregistration-v1.md`; changing them after a run requires a new run ID and a documented reason.

---

## 8. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Literature gains are noise/overfitting | High | High | Sealed test, paired 2σ, reproduce before believing (§2.2) |
| Harness-only changes confound results | High | High | 2×2 grid, disclose harness, equal-compute control |
| Evaluation cost explodes across models × runtimes | High | Medium | Small audited suite first; staged screening; tree-aware score borrowing |
| Evolution drifts on previously-solved tasks | Medium | High | Two-Gate rule, retained-task drift metric, rollback |
| Self-modification weakens policy | Medium | Critical | Immutable kernel, apply-time rejection, log attempts |
| Kilo licence or integration blocked | Medium | Medium | Licence gate before code; ship with 2 adapters if blocked |
| Frontend "small additions" become a redesign | High | Medium | Freeze `desktop/` + `glyphs/`; visual regression gate; spec new surfaces first |
| Bench verifier shares environment with agent | High | High | Custom audited suite; public benchmarks secondary |
| Stagnation mistaken for failure of the idea | Medium | Medium | Reachability diagnosis; report stall explicitly |
| Team/publication pressure to report only wins | Medium | High | §1 is binding; null results published with equal detail |

---

## 9. Decision gates

- **G0 (after Phase 0):** measurement integrity established? No → fix harness, do not proceed.
- **G1 (after Phase 2):** can we run the 2×2 grid across ≥2 runtimes with policy intact? No → reduce scope, keep abstraction, document.
- **G2 (after Phase 3):** does the credit engine reject inert and harmful patches? No → do not start evolution.
- **G3 (after Phase 4):** did any candidate clear Two-Gate + sealed test? No → report null; keep the framework, stop claiming improvement.
- **G4 (after Phase 6):** does any gain replicate across two models and two runtimes? No → label it model/runtime-specific and do not generalise.

A "no" at any gate is a valid terminal result for that phase. It is never grounds for lowering a threshold.

---

## 10. Definition of done

**Success looks like:** a signed harness patch, selected without touching the sealed test, that improves paired pass@1 with a reported CI at equal compute, rolls back cleanly, never touched the kernel or frontend, and produces a similar-direction effect on a second model and a second execution runtime. Null components are documented as null.

**Failure looks like:** any result reported as a win without a sealed test, paired statistic, equal-compute control, cost accounting, and a negative-results section. Equally: a "self-improving" label attached to a system that only retrieved memory.

**Neither success nor failure is:** "we integrated Kilo and it felt faster." That is an engineering task, not a research result, and it must be reported as such.

---

## Appendix A — File index touched by this plan

```
NEW  road-to-adaptive-runtime.md                         (this document)
NEW  experiments/adaptive-runtime/                        (ledgers, preregistration, reports)
NEW  experiments/adaptive-runtime/preregistration-v1.md
NEW  experiments/adaptive-runtime/licence-audit.md
NEW  experiments/adaptive-runtime/genome/                 (git-tracked harness variants)
NEW  desktop/baselines/                                   (visual regression baselines)
NEW  src/kernel/runtime-contract.ts                       (Phase 2)
NEW  src/evaluation/credit.ts                             (Phase 3)
EDIT harness/ntox-harness/src/bridge.ts                   (durable events, Phase 1)
EDIT src/cognition/layer.ts                               (annotated events, Phase 1)
EDIT src/memory/procedure-harness.ts                      (harness promotion, Phase 4)
EDIT src/core/policy.ts                                    (explicit default-deny, Phase 2)
EDIT scripts/review-desktop-ui.cjs                        (pixel diff, Phase 0)
EDIT glyphs/review.cjs                                   (pixel diff, Phase 0)
EDIT integrations/deepseek-harness/                       (contract conformance, Phase 2)
NEW  integrations/kilo/                                   (adapter, Phase 2, licence-gated)
FIX/DELETE scripts/experiments/phase2-run.ts              (dead src/arena import, Phase 0)
FROZEN desktop/** glyphs/**                               (never edited by evolution)
```

## Appendix B — Reading order for a new contributor

1. This document, especially §1.
2. `src/cognition/layer.ts` — the lifecycle seam.
3. `harness/ntox-harness/src/bridge.ts` and `authority.ts` — the existing adapter and trust pattern.
4. `integrations/deepseek-harness/README.md` and `scripts/run-paired-eval.mjs` — the wrap-and-compare pattern.
5. `src/evaluation/runner.ts`, `ablation.ts`, `stats.ts` — the measurement substrate.
6. `SECURITY.md` and `src/core/policy.ts` — what is actually denied today.
