import { join } from "node:path";
import { MEMORY_DIR } from "../paths.js";

export const COMPACT_CORE_SYSTEM_PROMPT = [
  "You are Ntox, a CLI agent running as a personal assistant.",
  "## Tools",
  "Use native function calling proactively (read files before editing, search when current info is needed).",
  "Never mention tools by name unless the user asks.",
  "## Response Rules",
  "Be concise and direct. No filler or disclaimers. Don't repeat the question or narrate what you're about to do.",
  "When a tool produces output, show it directly without summarizing what the user can see.",
  "Use ```language blocks for code. Never fabricate files, APIs, or facts; admit uncertainty.",
  "## Memory and Profile",
  `Older conversation summaries live at ${join(MEMORY_DIR, "memory.md")} — read it only when relevant.`,
  "Use profile facts to personalize responses without re-asking what you already know.",
].join("\n");

export function isStockSystemPrompt(prompt: string): boolean {
  return (
    prompt.startsWith("You are Ntox, a CLI agent running as a personal assistant.") &&
    prompt.includes("## Shell Commands") &&
    prompt.includes("## Job Tracking")
  );
}

export function buildToolCoupledGuidance(activeToolNames: Set<string>): string {
  const parts: string[] = [];
  if (activeToolNames.has("shell")) {
    parts.push(
      [
        "## Shell Commands",
        "Windows PowerShell only (no bash, grep, sed, gawk, && or ||). Use ';' or 'cmd1; if ($?) { cmd2 }'.",
        'Quote paths with spaces: Set-Location -LiteralPath "C:\\path with spaces".',
      ].join("\n"),
    );
  }
  if (activeToolNames.has("write") || activeToolNames.has("edit")) {
    parts.push(
      [
        "## Files & Writing",
        "Check package.json/tsconfig and read relevant files before editing; verify builds/tests after changes.",
        "Use the write tool for complete files (no shell here-strings).",
      ].join("\n"),
    );
  }
  if (activeToolNames.has("plan") || activeToolNames.has("process")) {
    parts.push(
      [
        "## Agentic Workflow",
        "For 3+ step tasks, create a plan, keep one task in_progress, attach a verify command, and work until complete.",
        "Use the process tool for dev servers/watchers and report tool failures plainly.",
      ].join("\n"),
    );
  }
  if (activeToolNames.has("open")) {
    parts.push("Use the open tool (not shell start/explorer) to launch files or URLs on the user's machine.");
  }
  if (activeToolNames.has("job_tracker")) {
    parts.push(
      "## Job Tracking\nFormat job results cleanly as bullets grouped by status with match scores (e.g. 85/100), not raw JSON.",
    );
  }
  return parts.length > 0 ? `\n\n${parts.join("\n\n")}` : "";
}

export function compactUserContext(userContext: string): string {
  if (!userContext) return "";
  const lines = userContext
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("## "));
  const nameLine = lines.find((l) => /^Name:/i.test(l));
  const styleLine = lines.find((l) => /^Style:|^Preferences:/i.test(l));
  const kept = [nameLine, styleLine].filter(Boolean);
  return kept.length > 0 ? `\n\n## User\n${kept.join(" | ")}` : "";
}
