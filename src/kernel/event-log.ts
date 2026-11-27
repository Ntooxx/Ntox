import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { EVENTS_DIR } from "../core/paths.js";
import { canonicalJson, GENESIS_HASH, type ExecutionEvent, type ExecutionEventInput } from "./execution-event.js";

export interface EventLogWriter {
  /** The only capability the runtime side receives: append. No read, no truncate. */
  append(input: ExecutionEventInput): ExecutionEvent;
}

export interface EventLogVerification {
  ok: boolean;
  count: number;
  firstError?: string;
}

export interface EventLogReader {
  verify(): EventLogVerification;
  events(fromStep?: number): ExecutionEvent[];
  /** Deterministic recorded-trace replay. Never executes a tool or mutates state. */
  replay(fromStep?: number): AsyncIterable<ExecutionEvent>;
}

interface Head {
  count: number;
  lastHash: string;
}

const sha256 = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex");
const defaultPath = (): string => join(EVENTS_DIR, "events.jsonl");
const headPath = (path: string): string => `${path}.head.json`;

function readHead(path: string): Head {
  const file = headPath(path);
  if (!existsSync(file)) return { count: 0, lastHash: GENESIS_HASH };
  const parsed = JSON.parse(readFileSync(file, "utf8")) as Head;
  if (!Number.isInteger(parsed.count) || typeof parsed.lastHash !== "string") {
    throw new Error("event log: malformed head record");
  }
  return parsed;
}

function digestOf(event: ExecutionEvent): string {
  return sha256(canonicalJson({ ...event, hash: "" }));
}

export function createEventLogWriter(path: string = defaultPath()): EventLogWriter {
  return {
    append(input: ExecutionEventInput): ExecutionEvent {
      mkdirSync(dirname(path), { recursive: true });
      const head = readHead(path);
      const event: ExecutionEvent = {
        ...input,
        stepIndex: head.count,
        recordedAt: new Date().toISOString(),
        prevHash: head.lastHash,
        hash: "",
      };
      event.hash = digestOf(event);
      appendFileSync(path, `${canonicalJson(event)}\n`, "utf8");
      writeFileSync(headPath(path), canonicalJson({ count: head.count + 1, lastHash: event.hash }), "utf8");
      return event;
    },
  };
}

export function createEventLogReader(path: string = defaultPath()): EventLogReader {
  function load(): { events: ExecutionEvent[]; verification: EventLogVerification } {
    if (!existsSync(path)) {
      return { events: [], verification: { ok: true, count: 0 } };
    }
    const lines = readFileSync(path, "utf8")
      .split(/\r?\n/)
      .filter((line) => line.length > 0);
    const events: ExecutionEvent[] = [];
    let previousHash = GENESIS_HASH;
    for (let index = 0; index < lines.length; index++) {
      try {
        const event = JSON.parse(lines[index]) as ExecutionEvent;
        if (event.stepIndex !== index) throw new Error(`stepIndex ${event.stepIndex} at line ${index}`);
        if (event.prevHash !== previousHash) throw new Error(`prevHash mismatch at line ${index}`);
        if (event.hash !== digestOf(event)) throw new Error(`hash mismatch at line ${index}`);
        events.push(event);
        previousHash = event.hash;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return { events, verification: { ok: false, count: events.length, firstError: reason } };
      }
    }
    let head: Head;
    try {
      head = readHead(path);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return { events, verification: { ok: false, count: events.length, firstError: `head: ${reason}` } };
    }
    if (head.count !== events.length || head.lastHash !== previousHash) {
      return {
        events,
        verification: {
          ok: false,
          count: events.length,
          firstError: "head does not match log tail (truncation or append without head update)",
        },
      };
    }
    return { events, verification: { ok: true, count: events.length } };
  }

  return {
    verify(): EventLogVerification {
      return load().verification;
    },
    events(fromStep = 0): ExecutionEvent[] {
      const { events, verification } = load();
      if (!verification.ok) throw new Error(`event log: integrity failed: ${verification.firstError}`);
      return events.filter((event) => event.stepIndex >= fromStep);
    },
    async *replay(fromStep = 0): AsyncIterable<ExecutionEvent> {
      // Verification happens before a single event is yielded: a tampered trace
      // must never reach the credit engine.
      for (const event of this.events(fromStep)) yield event;
    },
  };
}

/** Test/audit helper: truncate a log only in an isolated directory. Never exposed to the agent role. */
export function resetEventLog(path: string = defaultPath()): void {
  writeFileSync(path, "", "utf8");
  writeFileSync(headPath(path), canonicalJson({ count: 0, lastHash: GENESIS_HASH }), "utf8");
}
