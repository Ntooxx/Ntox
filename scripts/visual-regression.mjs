/**
 * Run both frozen-frontend screenshot suites and enforce the pixel-diff gate.
 *   npm run review:visual            -> verify against committed baselines
 *   npm run review:visual -- --capture -> create missing baselines (never overwrites)
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const capture = process.argv.includes("--capture");
const env = { ...process.env, VISUAL_BASELINE_MODE: capture ? "capture" : "verify" };
const suites = ["scripts/review-desktop-ui.cjs", "glyphs/review.cjs"];

let failed = false;
for (const suite of suites) {
  process.stdout.write(`\n[visual-regression] ${suite} (${env.VISUAL_BASELINE_MODE})\n`);
  const result = spawnSync(process.execPath, [suite], { cwd: root, env, stdio: "inherit" });
  if (result.status !== 0) {
    failed = true;
    process.stderr.write(`[visual-regression] FAILED: ${suite} exited ${result.status}\n`);
  }
}
if (failed) process.exit(1);
process.stdout.write("\n[visual-regression] all frozen-frontend screenshots match committed baselines\n");
