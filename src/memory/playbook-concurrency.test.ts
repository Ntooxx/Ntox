import { afterEach, describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PlaybookStore } from "./playbook.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ntox-playbook-concurrency-"));
  dirs.push(dir);
  const options = { path: join(dir, "playbook.json"), deltaPath: join(dir, "deltas.jsonl"), keyDir: dir };
  return { dir, options, a: new PlaybookStore(options), b: new PlaybookStore(options) };
}

describe("playbook persistence across writers", () => {
  it("preserves interleaved corrections and refreshes already loaded readers", () => {
    const { a, b } = fixture();
    a.list();
    b.list();
    a.upsertFromCorrection({ topicKey: "alpha", correction: "Alpha records sort descending." });
    b.upsertFromCorrection({ topicKey: "beta", correction: "Beta values are lowercase." });
    expect(
      a
        .list()
        .map((bullet) => bullet.section)
        .sort(),
    ).toEqual(["alpha", "beta"]);
    expect(b.list()).toEqual(a.list());
    expect(a.verifyIntegrity().ok).toBe(true);
  });

  it("preserves counters and revisions from separate sessions", () => {
    const { a, b } = fixture();
    const input = { topicKey: "alpha", correction: "Alpha records sort descending." };
    const bullet = a.upsertFromCorrection(input).bullet;
    b.list();
    a.markInjected({ sessionId: "a", turnId: "1", bulletIds: [bullet.id] });
    b.markInjected({ sessionId: "b", turnId: "1", bulletIds: [bullet.id] });
    a.credit({ sessionId: "a", turnId: "1", outcome: "helpful", reason: "pass" });
    b.credit({ sessionId: "b", turnId: "1", outcome: "helpful", reason: "pass" });
    a.upsertFromCorrection(input);
    expect(b.get(bullet.id)).toMatchObject({ injections: 2, helpful: 2, version: 2 });
    expect(b.verifyIntegrity().ok).toBe(true);
  });

  it("serializes concurrent processes without losing updates or forking the audit chain", async () => {
    const { options, a } = fixture();
    const moduleUrl = new URL("./playbook.ts", import.meta.url).href;
    const run = (prefix: string) =>
      new Promise<void>((resolve, reject) => {
        const script = `import { PlaybookStore } from ${JSON.stringify(moduleUrl)};
        const store = new PlaybookStore(${JSON.stringify(options)});
        store.list();
        for (let i=0;i<12;i++) store.upsertFromCorrection({topicKey:${JSON.stringify(prefix)}+i,correction:'Preserve all records.'});`;
        const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], {
          cwd: process.cwd(),
          stdio: ["ignore", "ignore", "pipe"],
        });
        let stderr = "";
        child.stderr.on("data", (chunk) => {
          stderr += String(chunk);
        });
        child.on("error", reject);
        child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(stderr || `exit ${code}`))));
      });
    await Promise.all([run("alpha"), run("beta")]);
    expect(a.list()).toHaveLength(24);
    expect(a.deltas().map((d) => d.seq)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(a.verifyIntegrity().ok).toBe(true);
  }, 20_000);

  it("refuses writes after audit corruption and leaves existing bytes unchanged", () => {
    const { a, options } = fixture();
    a.upsertFromCorrection({ topicKey: "alpha", correction: "Alpha records sort descending." });
    const before = readFileSync(options.path, "utf8");
    writeFileSync(options.deltaPath, "invalid json\n");
    expect(a.verifyIntegrity().ok).toBe(false);
    expect(() => a.upsertFromCorrection({ topicKey: "beta", correction: "No overwrite." })).toThrow("refused");
    expect(readFileSync(options.path, "utf8")).toBe(before);
  });

  it("keeps rollback bytes exact and other instances see the restored state", () => {
    const { a, b, options } = fixture();
    a.upsertFromCorrection({ topicKey: "alpha", correction: "Alpha records sort descending." });
    const target = a.state().seq;
    const before = readFileSync(options.path, "utf8");
    b.upsertFromCorrection({ topicKey: "beta", correction: "Beta values are lowercase." });
    expect(a.rollback(target, "review rollback").ok).toBe(true);
    expect(readFileSync(options.path, "utf8")).toBe(before);
    expect(b.list().map((bullet) => bullet.section)).toEqual(["alpha"]);
    b.upsertFromCorrection({ topicKey: "gamma", correction: "Gamma values are uppercase." });
    expect(a.list()).toHaveLength(2);
    expect(a.verifyIntegrity().ok).toBe(true);
  });
});
