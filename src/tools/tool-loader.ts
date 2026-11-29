import type { OpenAITool } from "./registry.js";

export const ACTIVATE_TOOLS_NAME = "activate_tools";

export const CORE_TOOL_NAMES = new Set(["read", "write", "edit", "grep", "glob", "ls", "shell", "search"]);

export const GROUNDED_TOOL_NAMES = new Set(["search", "web_read", "web_fetch"]);

const DEFERRED_TOOL_SUMMARIES: Record<string, string> = {
  web_read: "read/render webpage URL",
  web_fetch: "raw HTTP fetch URL",
  browse: "interactive headless browser",
  open: "open file/URL on OS",
  plan: "manage multi-step task plan",
  subagent: "spawn delegated subagent",
  process: "manage background server/process",
  checkpoint: "create/restore file checkpoints",
  schedule: "schedule recurring/cron jobs",
  notify: "send desktop notification",
  job_tracker: "track job applications",
  email_read: "read emails",
  email_send: "send email",
  tts: "text-to-speech audio",
  stt: "speech-to-text audio",
  image: "generate/edit image",
  profile_eval: "evaluate LinkedIn/profile URL",
};

const PREACTIVATE_PATTERNS: { pattern: RegExp; tools: string[] }[] = [
  { pattern: /\b(url|webpage|website|http|https|article|link|scrape|fetch)\b/i, tools: ["web_read", "web_fetch"] },
  { pattern: /\b(browser|browse|click|screenshot|playwright|puppeteer|dom)\b/i, tools: ["browse", "web_read"] },
  { pattern: /\b(open|launch|preview|show me|view)\b/i, tools: ["open"] },
  { pattern: /\b(plan|roadmap|checklist|multi-step|step by step)\b/i, tools: ["plan"] },
  { pattern: /\b(subagent|delegate|parallel agent)\b/i, tools: ["subagent"] },
  { pattern: /\b(server|daemon|watcher|dev server|background process|port)\b/i, tools: ["process"] },
  { pattern: /\b(checkpoint|rollback|undo edit|snapshot)\b/i, tools: ["checkpoint"] },
  { pattern: /\b(schedule|cron|every day|every morning|reminder|timer)\b/i, tools: ["schedule"] },
  { pattern: /\b(notify|notification|alert me)\b/i, tools: ["notify"] },
  { pattern: /\b(job|jobs|application|apply|interview|resume|career)\b/i, tools: ["job_tracker"] },
  { pattern: /\b(email|mail|inbox|gmail|send.*message)\b/i, tools: ["email_read", "email_send"] },
  { pattern: /\b(speak|voice|tts|read aloud|audio)\b/i, tools: ["tts"] },
  { pattern: /\b(transcribe|stt|speech to text|microphone)\b/i, tools: ["stt"] },
  { pattern: /\b(image|picture|draw|diagram|logo|illustration|png|jpg)\b/i, tools: ["image"] },
  { pattern: /\b(linkedin|profile)\b/i, tools: ["profile_eval"] },
];

function trimSentence(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const dot = clean.indexOf(". ");
  if (dot > 15 && dot <= maxChars) return clean.slice(0, dot + 1);
  return `${clean.slice(0, maxChars - 3).trim()}...`;
}

export function compactToolSchema(tool: OpenAITool): OpenAITool {
  if (tool.function.name === ACTIVATE_TOOLS_NAME) return tool;
  const params = tool.function.parameters as {
    type?: unknown;
    properties?: Record<string, Record<string, unknown>>;
    required?: unknown;
  };
  const nextProps: Record<string, Record<string, unknown>> = {};
  for (const [key, prop] of Object.entries(params.properties ?? {})) {
    if (prop && typeof prop.description === "string") {
      nextProps[key] = { ...prop, description: trimSentence(prop.description, 56) };
    } else {
      nextProps[key] = prop;
    }
  }
  return {
    type: "function",
    function: {
      name: tool.function.name,
      description: trimSentence(tool.function.description, 90),
      parameters: {
        ...params,
        properties: nextProps,
      },
    },
  };
}

export interface ToolSelectionResult {
  activeTools: OpenAITool[];
  deferredTools: OpenAITool[];
}

export function buildActivateToolsSchema(deferred: OpenAITool[]): OpenAITool {
  const catalog = deferred
    .map(
      (t) => `${t.function.name} (${DEFERRED_TOOL_SUMMARIES[t.function.name] ?? t.function.description.slice(0, 48)})`,
    )
    .join("; ");
  return {
    type: "function",
    function: {
      name: ACTIVATE_TOOLS_NAME,
      description: `Load additional tool schemas on demand before calling them. Available: ${catalog}`,
      parameters: {
        type: "object",
        properties: {
          names: {
            type: "array",
            items: { type: "string" },
            description: "Tool names to activate for this turn",
          },
        },
        required: ["names"],
      },
    },
  };
}

export function selectInitialTools(
  allTools: OpenAITool[],
  options: {
    route?: string;
    userInput: string;
    activeSkillTools?: string[];
  },
): ToolSelectionResult {
  if (allTools.length === 0) return { activeTools: [], deferredTools: [] };

  const preactivated = new Set<string>(options.activeSkillTools ?? []);
  if (options.route === "grounded") {
    for (const name of GROUNDED_TOOL_NAMES) preactivated.add(name);
  } else {
    for (const name of CORE_TOOL_NAMES) preactivated.add(name);
    for (const rule of PREACTIVATE_PATTERNS) {
      if (rule.pattern.test(options.userInput)) {
        for (const toolName of rule.tools) preactivated.add(toolName);
      }
    }
  }

  const activeBase: OpenAITool[] = [];
  const deferredTools: OpenAITool[] = [];
  for (const tool of allTools) {
    if (preactivated.has(tool.function.name)) activeBase.push(compactToolSchema(tool));
    else deferredTools.push(tool);
  }

  const activeTools = deferredTools.length > 0 ? [...activeBase, buildActivateToolsSchema(deferredTools)] : activeBase;
  return { activeTools, deferredTools };
}

export function activateDeferredTools(
  allTools: OpenAITool[],
  currentActive: OpenAITool[],
  requestedNames: string[],
): {
  activeTools: OpenAITool[];
  newlyActivated: string[];
  unknown: string[];
} {
  const allByName = new Map(allTools.map((t) => [t.function.name, t]));
  const activeNames = new Set(currentActive.map((t) => t.function.name).filter((name) => name !== ACTIVATE_TOOLS_NAME));
  const newlyActivated: string[] = [];
  const unknown: string[] = [];

  for (const raw of requestedNames) {
    const name = raw.trim();
    if (!name) continue;
    if (!allByName.has(name)) {
      unknown.push(name);
      continue;
    }
    if (!activeNames.has(name)) {
      activeNames.add(name);
      newlyActivated.push(name);
    }
  }

  const activeBase = allTools.filter((t) => activeNames.has(t.function.name)).map(compactToolSchema);
  const remainingDeferred = allTools.filter((t) => !activeNames.has(t.function.name));
  const activeTools =
    remainingDeferred.length > 0 ? [...activeBase, buildActivateToolsSchema(remainingDeferred)] : activeBase;

  return { activeTools, newlyActivated, unknown };
}
