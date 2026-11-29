import { describe, expect, it } from "vitest";
import type { OpenAITool } from "./registry.js";
import { ACTIVATE_TOOLS_NAME, activateDeferredTools, selectInitialTools } from "./tool-loader.js";

function makeTool(name: string): OpenAITool {
  return {
    type: "function",
    function: {
      name,
      description: `Tool ${name}`,
      parameters: { type: "object", properties: {}, required: [] },
    },
  };
}

const ALL_TOOLS = [
  "read",
  "write",
  "edit",
  "grep",
  "glob",
  "ls",
  "shell",
  "search",
  "web_read",
  "web_fetch",
  "plan",
  "job_tracker",
  "image",
].map(makeTool);

describe("tool-loader", () => {
  it("loads only core tools plus activate_tools by default on agentic routes", () => {
    const { activeTools, deferredTools } = selectInitialTools(ALL_TOOLS, {
      route: "agentic",
      userInput: "Fix the bug in src/index.ts",
    });
    const names = activeTools.map((t) => t.function.name);
    expect(names).toContain("read");
    expect(names).toContain("edit");
    expect(names).toContain(ACTIVATE_TOOLS_NAME);
    expect(names).not.toContain("job_tracker");
    expect(deferredTools.map((t) => t.function.name)).toContain("job_tracker");
  });

  it("loads only web tools plus activate_tools on grounded routes", () => {
    const { activeTools } = selectInitialTools(ALL_TOOLS, {
      route: "grounded",
      userInput: "What changed in the latest Node release?",
    });
    const names = activeTools.map((t) => t.function.name);
    expect(names).toEqual(["search", "web_read", "web_fetch", ACTIVATE_TOOLS_NAME]);
  });

  it("pre-activates domain tools matching user intent", () => {
    const { activeTools } = selectInitialTools(ALL_TOOLS, {
      route: "agentic",
      userInput: "Add this job application to my tracker",
    });
    expect(activeTools.map((t) => t.function.name)).toContain("job_tracker");
  });

  it("activates deferred tools mid-turn without duplicating existing tools", () => {
    const { activeTools } = selectInitialTools(ALL_TOOLS, {
      route: "agentic",
      userInput: "hello",
    });
    const expanded = activateDeferredTools(ALL_TOOLS, activeTools, ["plan", "read", "nonexistent"]);
    expect(expanded.newlyActivated).toEqual(["plan"]);
    expect(expanded.unknown).toEqual(["nonexistent"]);
    const names = expanded.activeTools.map((t) => t.function.name);
    expect(names).toContain("plan");
    expect(names.filter((n) => n === "read")).toHaveLength(1);
  });

  it("compacts verbose tool and parameter descriptions while keeping enum/required fields", () => {
    const verbose = {
      type: "function" as const,
      function: {
        name: "read",
        description:
          "Read a file from disk with line numbers. Extra secondary guidance that repeats obvious usage rules and takes extra tokens.",
        parameters: {
          type: "object",
          properties: {
            path: { type: "string", description: "Absolute or workspace-relative file path to read from disk" },
            mode: { type: "string", enum: ["full", "head"], description: "Reading mode" },
          },
          required: ["path"],
        },
      },
    };
    const { activeTools } = selectInitialTools([verbose], { route: "agentic", userInput: "read file" });
    expect(activeTools[0].function.description.length).toBeLessThanOrEqual(90);
    const props = activeTools[0].function.parameters.properties as Record<
      string,
      { description?: string; enum?: string[] }
    >;
    expect(props.path.description?.length).toBeLessThanOrEqual(56);
    expect(props.mode.enum).toEqual(["full", "head"]);
    expect(activeTools[0].function.parameters.required).toEqual(["path"]);
  });
});
