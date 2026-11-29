import type { AgentConfig } from "../core/agent.js";

export type RoutingMode = "legacy" | "auto" | "direct" | "grounded" | "agentic";
export type RouteKind = "direct" | "grounded" | "agentic";

export const ROUTING_MODES: readonly RoutingMode[] = ["legacy", "auto", "direct", "grounded", "agentic"] as const;

export const DEFAULT_DIRECT_SYSTEM_PROMPT =
  "Answer the user's question directly and concisely from what you already know. For math, logic, or multi-step questions, double-check your calculation step by step before giving the final answer. Do not call tools, do not search the web, and do not emit tool-call syntax unless the user explicitly asks for an external action.";

export interface RoutingSignals {
  freshness: boolean;
  research: boolean;
  memory: boolean;
  action: boolean;
}

export interface RoutingDecision {
  mode: RoutingMode;
  route: RouteKind;
  confidence: number;
  signals: RoutingSignals;
  reasons: string[];
  suppressSearch: boolean;
  suppressCognitiveSections: boolean;
  suppressTools: boolean;
}

const FRESHNESS_PATTERN =
  /\b(today|yesterday|latest|current|now|recent|recently|newest|release[ds]?|version|changelog|docs?|documentation|spec|202\d|oggi|ieri|recente|attuale|ultima|versione)\b/i;
const RESEARCH_PATTERN =
  /\b(novel(?:ty)?|original(?:ity)?|saturat(?:ed|ion)|prior work|related work|literature|state of the art|research gap|already (?:been )?done|has anyone|recent papers?|benchmark|paper|arxiv|search|look up|google|browse|cerca|ricerca)\b/i;
const MEMORY_PATTERN =
  /\b(remember|recall|you said|we decided|codename|last time|before|earlier|correction|wrong|instead|actually|rather|my |our |ricordi|ricorda|prima|detto|sbagliato)\b/i;
const ACTION_PATTERN =
  /\b(read|list|grep|find|check|inspect|patch|fix|delete|remove|rename|run|build|test|open|write|edit|create|install|execute|deploy|fetch|git|npm|docker|file|repository|repo|folder|path|command|shell|src|esegui|scrivi|leggi|cartella)\b|\b[a-z0-9_.-]+\.(ts|tsx|js|jsx|mjs|cjs|json|md|py|rs|go|yml|yaml|toml|txt)\b/i;

export function detectRoutingSignals(input: string): RoutingSignals {
  return {
    freshness: FRESHNESS_PATTERN.test(input),
    research: RESEARCH_PATTERN.test(input),
    memory: MEMORY_PATTERN.test(input),
    action: ACTION_PATTERN.test(input),
  };
}

export function decideRouting(userInput: string, mode: RoutingMode = "legacy"): RoutingDecision {
  const signals = detectRoutingSignals(userInput);
  const reasons: string[] = [];
  let route: RouteKind;

  if (mode === "legacy") {
    route = "agentic";
    reasons.push("legacy routing keeps the full agentic path");
  } else if (mode === "direct" || mode === "grounded" || mode === "agentic") {
    route = mode;
    reasons.push(`forced ${mode} route`);
  } else if (signals.action || signals.memory) {
    route = "agentic";
    if (signals.action) reasons.push("action or workspace signal");
    if (signals.memory) reasons.push("memory or correction signal");
  } else if (signals.research || signals.freshness) {
    route = "grounded";
    if (signals.research) reasons.push("research or explicit search signal");
    if (signals.freshness) reasons.push("freshness signal");
  } else {
    route = "direct";
    reasons.push("no external-evidence signal");
  }

  const matched = Object.values(signals).filter(Boolean).length;
  const confidence = Math.min(0.95, 0.65 + matched * 0.1);

  return {
    mode,
    route,
    confidence,
    signals,
    reasons,
    suppressSearch: route === "direct",
    suppressCognitiveSections: route !== "agentic",
    suppressTools: route === "direct",
  };
}

export function isRoutingMode(value: string): value is RoutingMode {
  return (ROUTING_MODES as readonly string[]).includes(value);
}

export function routingOverrides(mode: RoutingMode): Partial<AgentConfig> {
  return { routingMode: mode };
}
