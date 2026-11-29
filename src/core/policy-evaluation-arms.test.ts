import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { Tool, WorkspaceProfile } from "../types/index.js";
import { createPolicyRuntime, enforceToolPolicy } from "./policy.js";
import { EVENTS_DIR, MEMORY_DIR, PLAYBOOK_DELTA_PATH, PLAYBOOK_PATH, PROCEDURES_DIR } from "./config.js";
import { setInteractiveApproval } from "../tools/approval.js";

/**
 * Phase 0 functional regression: the policy paths an evaluation arm depends on.
 * These tests freeze CURRENT behaviour. In particular, `allowedTools: []` is
 * 'no restriction', not default-deny — see §3.2 / §5 of road-to-adaptive-runtime.md.
 * Phase 2 must change that explicitly; this file is the before-picture.
 */
function root(): string {
  const dir = join(tmpdir(), `ntox-arms-${randomUUID().slice(0, 8)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function profile(workspaceRoot: string, overrides: Partial<WorkspaceProfile> = {}): WorkspaceProfile {
  return {
    id: "eval-arm",
    name: "Evaluation arm",
    workspaceRoot,
    readRoots: [workspaceRoot],
    writeRoots: [workspaceRoot],
    allowedTools: [],
    shellPolicy: "approval-required",
    networkPolicy: "browser-allowed",
    autoCheckpoint: false,
    memoryAccess: "summaries",
    ...overrides,
  };
}

function tool(name: string): Tool {
  return { name, description: "", parameters: {}, execute: async () => ({ success: true }) };
}

const dirs: string[] = [];
afterEach(() => {
  setInteractiveApproval(null);
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("evaluation-arm policy regression (Phase 0 baseline behaviour)", () => {
  it("an empty allowedTools list currently means no tool-name restriction", async () => {
    const workspace = root();
    dirs.push(workspace);
    const runtime = createPolicyRuntime(profile(workspace, { allowedTools: [] }));
    const result = await enforceToolPolicy(tool("plan"), runtime).execute({ text: "x" });
    expect(result.success).toBe(true);
    expect(runtime.decisions.at(-1)?.reason).toBe("Tool allowed");
  });

  it("a non-empty allowlist denies unlisted tools without an interactive grant", async () => {
    const workspace = root();
    dirs.push(workspace);
    const runtime = createPolicyRuntime(profile(workspace, { allowedTools: ["read"] }));
    const result = await enforceToolPolicy(tool("plan"), runtime).execute({ text: "x" });
    expect(result.success).toBe(false);
    expect(result.error).toContain("POLICY_DENIED: Tool not allowed for profile");
  });

  it("shellPolicy=disabled denies shell before any command inspection", async () => {
    const workspace = root();
    dirs.push(workspace);
    const runtime = createPolicyRuntime(profile(workspace, { shellPolicy: "disabled" }));
    const result = await enforceToolPolicy(tool("shell"), runtime).execute({
      command: "echo harmless",
      workdir: workspace,
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain("Shell disabled for profile");
  });

  it("networkPolicy=disabled denies fetch tools", async () => {
    const workspace = root();
    dirs.push(workspace);
    const runtime = createPolicyRuntime(profile(workspace, { networkPolicy: "disabled" }));
    const result = await enforceToolPolicy(tool("web_fetch"), runtime).execute({ url: "https://example.invalid" });
    expect(result.success).toBe(false);
    expect(result.error).toContain("Network disabled for profile");
  });

  it("the raw memory store stays denied under the default summaries scope even with matching roots", async () => {
    const workspace = root();
    dirs.push(workspace);
    const raw = join(MEMORY_DIR, `arm-raw-${randomUUID().slice(0, 8)}.json`);
    const runtime = createPolicyRuntime(
      profile(workspace, { readRoots: [workspace, MEMORY_DIR], writeRoots: [workspace, MEMORY_DIR] }),
    );
    const result = await enforceToolPolicy(tool("read"), runtime).execute({ path: raw });
    expect(result.success).toBe(false);
    expect(result.error).toContain("Memory access denied");
  });

  it("memoryAccess=full is an explicit grant that opens raw memory (current behaviour)", async () => {
    const workspace = root();
    dirs.push(workspace);
    const raw = join(MEMORY_DIR, `arm-raw-granted-${randomUUID().slice(0, 8)}.json`);
    const runtime = createPolicyRuntime(
      profile(workspace, {
        memoryAccess: "full",
        readRoots: [workspace, MEMORY_DIR],
        writeRoots: [workspace, MEMORY_DIR],
      }),
    );
    const result = await enforceToolPolicy(tool("read"), runtime).execute({ path: raw });
    expect(result.success).toBe(true);
  });

  it("the procedure store is harness-authority-only and no profile grant opens it", async () => {
    const workspace = root();
    dirs.push(workspace);
    const raw = join(PROCEDURES_DIR, `arm-proc-${randomUUID().slice(0, 8)}.json`);
    const runtime = createPolicyRuntime(
      profile(workspace, {
        memoryAccess: "full",
        readRoots: [workspace, PROCEDURES_DIR],
        writeRoots: [workspace, PROCEDURES_DIR],
      }),
    );
    const result = await enforceToolPolicy(tool("read"), runtime).execute({ path: raw });
    expect(result.success).toBe(false);
    expect(result.error).toContain("harness-authority-only");
  });

  it("the durable event log is harness-authority-only and no profile grant opens it", async () => {
    const workspace = root();
    dirs.push(workspace);
    const raw = join(EVENTS_DIR, `arm-events-${randomUUID().slice(0, 8)}.jsonl`);
    const runtime = createPolicyRuntime(
      profile(workspace, {
        memoryAccess: "full",
        readRoots: [workspace, EVENTS_DIR],
        writeRoots: [workspace, EVENTS_DIR],
      }),
    );
    const result = await enforceToolPolicy(tool("read"), runtime).execute({ path: raw });
    expect(result.success).toBe(false);
    expect(result.error).toContain("harness-authority-only");
  });

  it("the scored playbook store and delta log are harness-authority-only", async () => {
    const workspace = root();
    dirs.push(workspace);
    const runtime = createPolicyRuntime(
      profile(workspace, {
        memoryAccess: "full",
        readRoots: [workspace, MEMORY_DIR],
        writeRoots: [workspace, MEMORY_DIR],
      }),
    );
    for (const raw of [PLAYBOOK_PATH, PLAYBOOK_DELTA_PATH]) {
      const result = await enforceToolPolicy(tool("read"), runtime).execute({ path: raw });
      expect(result.success).toBe(false);
      expect(result.error).toContain("harness-authority-only");
    }
  });
});
