import { describe, expect, it } from "vitest";
import type { Message } from "../../types/index.js";
import { foldToolHistory } from "./history-fold.js";

describe("foldToolHistory", () => {
  it("keeps recent tool batches intact and folds older tool results without mutating input", () => {
    const big1 = "A".repeat(500);
    const big2 = "B".repeat(500);
    const big3 = "C".repeat(500);
    const messages: Message[] = [
      { role: "user", content: "step 1" },
      { role: "assistant", content: "(tool call)", tool_calls: [{ id: "1", name: "read", arguments: "{}" }] },
      { role: "tool", tool_call_id: "1", content: big1 },
      { role: "assistant", content: "(tool call)", tool_calls: [{ id: "2", name: "read", arguments: "{}" }] },
      { role: "tool", tool_call_id: "2", content: big2 },
      { role: "assistant", content: "(tool call)", tool_calls: [{ id: "3", name: "read", arguments: "{}" }] },
      { role: "tool", tool_call_id: "3", content: big3 },
    ];

    const folded = foldToolHistory(messages, 2);
    expect(folded[2].content).toContain("[folded earlier tool_result");
    expect(folded[2].content.length).toBeLessThan(big1.length);
    expect(folded[4].content).toBe(big2);
    expect(folded[6].content).toBe(big3);
    expect(messages[2].content).toBe(big1);
  });
});
