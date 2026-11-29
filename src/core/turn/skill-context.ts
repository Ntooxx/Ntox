import { hashText } from "../../mind/util.js";
import { LOCAL_MINILM_TAG } from "../../memory/embedding-service.js";
import { buildNarrative } from "../../memory/narrative.js";
import { renderPlanContext } from "../../tools/plan.js";
import type { ContextKind } from "../../mind/types.js";
import type { SkillTriggerMatch } from "../../types/index.js";
import type { TurnContext } from "./turn-types.js";

export async function buildSkillContext(ctx: TurnContext): Promise<void> {
  const { cfg, callbacks, userInput, pendingContextRecords } = ctx;
  const compact = cfg.compactRuntimeEnabled === true;
  const modular = cfg.modularPromptEnabled ?? compact;
  const isDirectModular = modular && ctx.routing?.route === "direct";
  // 6. Cognitive kernel (once, cached)
  callbacks.onPhase?.("reasoning");
  let cognitiveContext = "";
  ctx.lastCognitiveResult = null;
  if (cfg.cognitiveKernel.isEnabled() && !isDirectModular) {
    ctx.lastCognitiveResult = cfg.cognitiveKernel.process(userInput);
    cognitiveContext = ctx.lastCognitiveResult.cognitiveContext;
    if (callbacks.onCognitive) {
      const r = ctx.lastCognitiveResult;
      const summary = `compressed ${r.primitive.domains.length} domains -> ${r.patterns.length} patterns`;
      if (ctx.currentTrace) ctx.currentTrace.cognitiveSummary = summary;
      callbacks.onCognitive(summary);
    }
  }

  if (cognitiveContext && ctx.mindTurn && ctx.mind) {
    pendingContextRecords.push({
      section: "cognition",
      kind: "pattern" as ContextKind,
      id: `patterns:${hashText(cognitiveContext)}`,
      text: cognitiveContext,
      relevance: 0.6,
    });
  }

  // 7. User profile
  const userContext = cfg.userModel.buildUserContext();
  const planContext = renderPlanContext(cfg.sessionId);

  // 7b. Narrative — session continuity
  let narrativeContext = "";
  if (cfg.memoryEnabled && !isDirectModular) {
    const recentEpisodes = cfg.memory.getRecent(5);
    const profile = cfg.userModel.getProfile();
    const narrative = buildNarrative(recentEpisodes, profile);
    if (narrative) narrativeContext = `\n\n## Session Continuity\n${narrative}`;
  }

  // 8. Unified skill matching — registry + library triggers
  let skillMatches: SkillTriggerMatch[] = [];
  let skillContext = "";
  let activeSkillTools: string[] | undefined;
  const libraryFrameworkContext = "";
  const skillMaxChars = modular ? 2400 : undefined;

  if (!isDirectModular) {
    const regMatches = cfg.skillExecutor.findMatchingSkills(userInput);
    skillMatches.push(...regMatches);

    if (cfg.skillLibrary) {
      const libTriggers = cfg.skillLibrary.findByTrigger(userInput);
      for (const m of libTriggers) {
        const def = cfg.skillLibrary.toSkillDefinition(m.skill);
        def.prompt = cfg.skillLibrary.getContextForQuery(m.skill.name, userInput, skillMaxChars) ?? def.description;
        skillMatches.push({ skill: def, confidence: m.confidence });
      }

      if (
        cfg.skillSemanticMatchEnabled &&
        ctx.queryEmbedding &&
        (ctx.embeddingModel?.startsWith("remote:") || ctx.embeddingModel === LOCAL_MINILM_TAG)
      ) {
        try {
          const semantic = await cfg.skillLibrary.findSemantic(ctx.queryEmbedding, ctx.embeddingModel, 5, {
            cacheOnly: modular,
          });
          for (const match of semantic) {
            const def = cfg.skillLibrary.toSkillDefinition(match.skill);
            def.prompt =
              cfg.skillLibrary.getContextForQuery(match.skill.name, userInput, skillMaxChars) ?? def.description;
            skillMatches.push({ skill: def, confidence: Math.min(0.95, 0.35 + match.similarity * 0.75) });
          }
        } catch (error) {
          console.error("[skill-semantic]", error);
        }
      }
    }
  }

  const seenSkills = new Set<string>();
  skillMatches = skillMatches
    .filter((m) => {
      const isNew = !seenSkills.has(m.skill.name);
      seenSkills.add(m.skill.name);
      return isNew;
    })
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 1);

  if (skillMatches.length > 0) {
    const top = skillMatches[0];
    skillContext = `\n\n## Active Skill: ${top.skill.name}\n${top.skill.prompt}`;
    if (top.skill.tools.length > 0) activeSkillTools = top.skill.tools;
    if (!top.skill.isExternal) {
      cfg.skillExecutor.incrementUsage(top.skill.name);
    }
    cfg.analytics.trackSkillTrigger(top.skill.name);
    if (ctx.currentTrace) ctx.currentTrace.skill = { name: top.skill.name, confidence: top.confidence };
    if (callbacks.onSkillTriggered) {
      callbacks.onSkillTriggered(top.skill.name, top.confidence);
    }
  }

  const alivePulse = ctx.alive?.pulse();
  if (alivePulse) ctx.publishAliveActions(alivePulse, callbacks);
  const aliveContext = ctx.alive?.consumeWakeContext() ?? "";

  if (ctx.mindTurn && ctx.mind) {
    const topSkillMatch = skillMatches[0];
    if (topSkillMatch && skillContext) {
      pendingContextRecords.push({
        section: "skills",
        kind: "skill" as ContextKind,
        id: `skill:${topSkillMatch.skill.name}`,
        text: skillContext,
        relevance: topSkillMatch.confidence,
      });
    }
  }
  ctx.cognitiveContext = cognitiveContext;
  ctx.userContext = userContext;
  ctx.planContext = planContext;
  ctx.narrativeContext = narrativeContext;
  ctx.skillContext = skillContext;
  ctx.activeSkillTools = activeSkillTools;
  ctx.libraryFrameworkContext = libraryFrameworkContext;
  ctx.aliveContext = aliveContext;
}
