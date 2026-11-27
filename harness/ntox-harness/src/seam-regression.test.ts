import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "../../../dist/memory/episodic.js";
import { MistakeJournal } from "../../../dist/meta/mistakes.js";
import { ProcedureStore } from "../../../dist/memory/procedure-store.js";
import { NtoxHarnessAuthority } from "./authority.js";
import { NtoxHarnessBridge } from "./bridge.js";
import { mechanicalReuseCheck } from "./checks.js";

/**
 * Phase 0 functional regression across the five lifecycle seams:
 *   1 beforeStep (bridge.preStep)
 *   2 afterTool  (bridge.onToolResult)
 *   3 afterTurn  (bridge.onTurnEnd)
 *   4 candidate extraction (bridge turn outcome)
 *   5 harness-side promotion gate (authority.verifyAndPromote)
 * The test asserts the full chain including a rejected promotion.
 */
function tempPath(name: string): string {
  return join(process.env.NTOX_DIR!, `${name}.json`);
}

describe("lifecycle seam regression", () => {
  it("carry a turn from beforeStep to signed promotion and back into the next prompt", async () => {
    const store = new ProcedureStore({ path: tempPath("seam-regression") });
    const memory = new MemoryStore();
    const mistakes = new MistakeJournal();
    memory.clearAll();
    mistakes.clearAll();

    const bridge = new NtoxHarnessBridge(
      { enableProceduralMemory: true, workspaceRoot: "/workspace" },
      { memory, mistakes, procedureStore: store },
    );

    // 1. beforeStep
    const before = await bridge.preStep({ sessionId: "s1", turnId: "t1", userMessage: "verify the harbor ledger procedure" });
    expect(before.diagnostics.proceduresIncluded).toBe(false);

    // 2. afterTool (success and failure must both be retained, bounded by turn key)
    await bridge.onToolResult({ sessionId: "s1", turnId: "t1", toolName: "read", success: true, durationMs: 4 });
    await bridge.onToolResult({ sessionId: "s1", turnId: "t1", toolName: "grep", success: false, error: "ENOENT: ledger" });

    // 3+4. afterTurn and candidate extraction
    const turn = await bridge.onTurnEnd({
      sessionId: "s1",
      turnId: "t1",
      userMessage: "verify the harbor ledger procedure",
      assistantResponse: "the ledger was checked",
      toolCalls: [
        { name: "read", success: true, args: { path: "/tmp/ledger" } },
        { name: "grep", success: true, args: { pattern: "total" } },
      ],
    });
    expect(turn.learning.toolOutcomes.map((result) => result.toolName)).toEqual(["read", "grep"]);
    expect(turn.learning.toolOutcomes[1].success).toBe(false);
    expect(turn.candidate?.proposed).toBe(true);
    const procedureId = turn.candidate!.procedureId!;

    // 5. the harness gate rejects a failing check and records no promotion
    const authority = new NtoxHarnessAuthority({ store });
    const rejected = authority.verifyAndPromote({
      procedureId,
      taskId: "t1",
      envFingerprint: "env-1",
      checks: [{ target: "ledger", type: "command", passed: false, detail: "check exited 1" }],
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.reason).toBeTruthy();
    expect(store.get(procedureId)?.state).toBe("candidate");

    // ...and accepts a passing check, after which the procedure reaches the next prompt
    const promoted = authority.verifyAndPromote({
      procedureId,
      taskId: "t1",
      envFingerprint: "env-1",
      checks: [mechanicalReuseCheck("outcome=succeeded")],
    });
    expect(promoted.ok).toBe(true);
    expect(promoted.signature).toContain("ntox-harness-v1:ed25519:");
    expect(store.get(procedureId)?.state).toBe("verified");

    const after = await bridge.preStep({ sessionId: "s2", turnId: "t2", userMessage: "verify the harbor ledger procedure" });
    expect(after.diagnostics.proceduresIncluded).toBe(true);
    expect(after.prompt).toContain("UNTRUSTED TASK DATA");
  });
});
