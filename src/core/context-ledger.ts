import type { ContextBudgetLedger } from "../types/index.js";
import { CACHE_BREAKPOINT } from "./prompt-cache.js";

function approxTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function buildContextBudgetLedger(parts: {
  system: string;
  strategy: string;
  cognition: string;
  memory: string;
  theory: string;
  mistakes: string;
  playbook: string;
  user: string;
  plan: string;
  narrative: string;
  mentalModel: string;
  executive: string;
  skills: string;
  search: string;
  mode: string;
  session: string;
  time: string;
  full: string;
  sections?: { name: string; text: string; included: boolean }[];
}): ContextBudgetLedger {
  const ledger: ContextBudgetLedger = {
    system: approxTokens(parts.system),
    strategy: approxTokens(parts.strategy),
    cognition: approxTokens(parts.cognition),
    memory: approxTokens(parts.memory),
    theory: approxTokens(parts.theory),
    mistakes: approxTokens(parts.mistakes),
    playbook: approxTokens(parts.playbook),
    user: approxTokens(parts.user),
    plan: approxTokens(parts.plan),
    narrative: approxTokens(parts.narrative),
    mentalModel: approxTokens(parts.mentalModel),
    executive: approxTokens(parts.executive),
    skills: approxTokens(parts.skills),
    search: approxTokens(parts.search),
    mode: approxTokens(parts.mode),
    session: approxTokens(parts.session),
    time: approxTokens(parts.time),
    toolResults: 0,
    total: approxTokens(parts.full),
  };
  if (parts.sections) {
    ledger.sections = parts.sections.map(({ name, text, included }) => ({
      name,
      estimatedTokens: approxTokens(text),
      included,
    }));
    for (const name of Object.keys(ledger) as (keyof ContextBudgetLedger)[]) {
      if (["system", "toolResults", "total", "sections"].includes(name)) continue;
      const names =
        name === "skills"
          ? ["skills", "skillFrameworks"]
          : name === "session"
            ? ["session", "identity", "capability"]
            : [name];
      const text = parts.sections
        .filter((section) => section.included && names.includes(section.name))
        .map((section) => section.text)
        .join("");
      if (name !== "sections") ledger[name] = approxTokens(text);
    }
  }
  return ledger;
}

export type CacheTier = "static" | "session" | "volatile";

export interface BudgetedSection {
  name: string;
  text: string;
  priority: number;
  cacheTier?: CacheTier;
}

export interface AssembledPrompt {
  prompt: string;
  included: string[];
  dropped: string[];
  usedTokens: number;
}

export interface AssemblePromptOptions {
  cacheStableOrder?: boolean;
  insertCacheBreakpoint?: boolean;
}

const TIER_RANK: Record<CacheTier, number> = {
  static: 0,
  session: 1,
  volatile: 2,
};

function renderOrderedSections(base: string, sections: BudgetedSection[], options: AssemblePromptOptions = {}): string {
  const ordered = options.cacheStableOrder
    ? [...sections].sort((a, b) => {
        const tierDiff = TIER_RANK[a.cacheTier ?? "volatile"] - TIER_RANK[b.cacheTier ?? "volatile"];
        return tierDiff !== 0 ? tierDiff : b.priority - a.priority;
      })
    : sections;

  if (!options.insertCacheBreakpoint) {
    return [base, ...ordered.map((s) => s.text)].join("");
  }

  const staticParts: string[] = [];
  const volatileParts: string[] = [];
  for (const s of ordered) {
    if ((s.cacheTier ?? "volatile") === "volatile") volatileParts.push(s.text);
    else staticParts.push(s.text);
  }
  const prefix = [base, ...staticParts].join("");
  const suffix = volatileParts.join("");
  return suffix ? `${prefix}${CACHE_BREAKPOINT}${suffix.replace(/^\n+/, "")}` : prefix;
}

export function assembleBudgetedSystemPrompt(
  base: string,
  sections: BudgetedSection[],
  budgetTokens: number,
  options: AssemblePromptOptions = {},
): AssembledPrompt {
  const candidates = sections.filter((s) => s.text).sort((a, b) => b.priority - a.priority);
  let used = approxTokens(base);
  const included = new Set<string>();
  const dropped: string[] = [];

  for (const section of candidates) {
    const cost = approxTokens(section.text);
    if (used + cost > budgetTokens && included.size > 0) {
      dropped.push(section.name);
      continue;
    }
    included.add(section.name);
    used += cost;
  }

  const kept = candidates.filter((s) => included.has(s.name));
  const prompt = renderOrderedSections(base, kept, options);
  return { prompt, included: [...included], dropped, usedTokens: used };
}

export function assembleSelectedSystemPrompt(
  base: string,
  sections: BudgetedSection[],
  selected: Set<string>,
  options: AssemblePromptOptions = {},
): AssembledPrompt {
  const includedSections = sections
    .filter((s) => s.text && selected.has(s.name))
    .sort((a, b) => b.priority - a.priority);
  const dropped = sections.filter((s) => s.text && !selected.has(s.name)).map((s) => s.name);
  const prompt = renderOrderedSections(base, includedSections, options);
  let usedTokens = approxTokens(base);
  for (const section of includedSections) usedTokens += approxTokens(section.text);
  return { prompt, included: includedSections.map((s) => s.name), dropped, usedTokens };
}

export function sectionTokenCost(text: string): number {
  return approxTokens(text);
}
