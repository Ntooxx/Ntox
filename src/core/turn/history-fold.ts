import type { Message } from "../../types/index.js";

const FOLD_PREVIEW_CHARS = 120;

function summarizeToolContent(content: string): string {
  const clean = content
    .replace(/<<<UNTRUSTED:[^>]+>>>/g, "")
    .replace(/<<<END_UNTRUSTED:[^>]+>>>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const preview = clean.length > FOLD_PREVIEW_CHARS ? `${clean.slice(0, FOLD_PREVIEW_CHARS - 3)}...` : clean;
  return `[folded earlier tool_result (${content.length} chars): ${preview}]`;
}

/**
 * Returns a view of `messages` where older `role: "tool"` payloads beyond the most
 * recent `keepRecentBatches` assistant tool-call turns are folded to compact receipts.
 * Never mutates the underlying session message array.
 */
export function foldToolHistory(messages: Message[], keepRecentBatches: number = 2): Message[] {
  const batchIndices: number[] = [];
  let inToolBatch = false;
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role === "tool") {
      if (!inToolBatch) {
        batchIndices.push(i);
        inToolBatch = true;
      }
    } else {
      inToolBatch = false;
    }
  }
  if (batchIndices.length <= keepRecentBatches) return messages;
  const keepFromIndex = batchIndices[batchIndices.length - keepRecentBatches];
  return messages.map((msg, idx) => {
    if (idx >= keepFromIndex || msg.role !== "tool" || msg.content.length <= FOLD_PREVIEW_CHARS + 40) {
      return msg;
    }
    return { ...msg, content: summarizeToolContent(msg.content) };
  });
}
