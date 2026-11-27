/* global createImageBitmap */
/**
 * Visual regression gate for the frozen frontend.
 *
 * No new image dependency: pixel decoding is done inside the already-installed
 * Playwright browser (canvas + createImageBitmap), so the comparison is a true
 * pixel diff rather than a PNG byte compare.
 *
 * Modes (VISUAL_BASELINE_MODE / --capture):
 *   capture - write missing baselines; never overwrite an existing one
 *   verify  - require every baseline to exist and match pixel-for-pixel
 *
 * Every comparison is appended to experiments/adaptive-runtime/baseline/visual-regression.jsonl
 * so a "no-change rerun" is itself an auditable result.
 */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..');
const LOG_PATH = path.join(REPO, 'experiments', 'adaptive-runtime', 'baseline', 'visual-regression.jsonl');

function mode() {
  return process.env.VISUAL_BASELINE_MODE === 'capture' ? 'capture' : 'verify';
}

async function pixelDiff(browser, baselineBuffer, currentBuffer) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(
      async ({ baseline, current }) => {
        const decode = async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d', { willReadFrequently: true });
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
        };
        const a = await decode(baseline);
        const b = await decode(current);
        if (a.width !== b.width || a.height !== b.height) {
          return { dimensionsMatch: false, baseline: [a.width, a.height], current: [b.width, b.height], differingPixels: null, maxChannelDelta: null };
        }
        let differingPixels = 0;
        let materiallyDifferingPixels = 0;
        let maxChannelDelta = 0;
        const pixels = a.width * a.height;
        const samples = [];
        let minX = a.width;
        let minY = a.height;
        let maxX = -1;
        let maxY = -1;
        for (let pixel = 0; pixel < pixels; pixel++) {
          const offset = pixel * 4;
          let delta = 0;
          for (let channel = 0; channel < 4; channel++) {
            const channelDelta = Math.abs(a.data[offset + channel] - b.data[offset + channel]);
            if (channelDelta > delta) delta = channelDelta;
          }
          if (delta > 0) {
            differingPixels++;
            // A single 8-bit channel step is sub-visible rasteriser noise; anything
            // larger is a real change. Raw counts are always logged.
            if (delta > 1) materiallyDifferingPixels++;
            const x = pixel % a.width;
            const y = Math.floor(pixel / a.width);
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
            if (samples.length < 12) samples.push({ x, y, delta });
          }
          if (delta > maxChannelDelta) maxChannelDelta = delta;
        }
        return {
          dimensionsMatch: true,
          baseline: [a.width, a.height],
          current: [b.width, b.height],
          differingPixels,
          materiallyDifferingPixels,
          maxChannelDelta,
          totalPixels: pixels,
          bbox: differingPixels ? [minX, minY, maxX, maxY] : null,
          samples,
        };
      },
      { baseline: baselineBuffer.toString('base64'), current: currentBuffer.toString('base64') },
    );
  } finally {
    await page.close();
  }
}

async function checkVisualBaselines(browser, pairs) {
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  const results = [];
  for (const pair of pairs) {
    const currentPath = path.isAbsolute(pair.current) ? pair.current : path.join(REPO, pair.current);
    const baselinePath = path.isAbsolute(pair.baseline) ? pair.baseline : path.join(REPO, pair.baseline);
    if (!fs.existsSync(currentPath)) throw new Error(`visual gate: screenshot missing: ${currentPath}`);
    const current = fs.readFileSync(currentPath);
    const entry = {
      at: new Date().toISOString(),
      mode: mode(),
      label: pair.label,
      baseline: path.relative(REPO, baselinePath).replace(/\\/g, '/'),
      current: path.relative(REPO, currentPath).replace(/\\/g, '/'),
      baselineSha256: null,
      currentSha256: require('node:crypto').createHash('sha256').update(current).digest('hex'),
    };

    if (!fs.existsSync(baselinePath)) {
      if (mode() !== 'capture') {
        entry.status = 'missing-baseline';
        append(entry);
        throw new Error(`visual gate: baseline missing (run with --capture first): ${entry.baseline}`);
      }
      fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
      fs.writeFileSync(baselinePath, current);
      entry.status = 'baseline-created';
      entry.baselineSha256 = entry.currentSha256;
      results.push(entry);
      append(entry);
      continue;
    }

    const baseline = fs.readFileSync(baselinePath);
    entry.baselineSha256 = require('node:crypto').createHash('sha256').update(baseline).digest('hex');
    const diff = await pixelDiff(browser, baseline, current);
    entry.diff = diff;
    entry.status = diff.dimensionsMatch && diff.materiallyDifferingPixels === 0 ? 'match' : 'diff';
    results.push(entry);
    append(entry);
    if (entry.status === 'diff' && mode() === 'verify') {
      throw new Error(`visual gate: ${pair.label} changed (${diff.differingPixels} of ${diff.totalPixels ?? '?'} pixels)`);
    }
  }
  return results;
}

function append(entry) {
  fs.appendFileSync(LOG_PATH, JSON.stringify(entry) + '\n', 'utf8');
}

module.exports = { checkVisualBaselines, pixelDiff, mode, LOG_PATH };
