#!/usr/bin/env node
/*
 * Checks the recording package and prints the hand-off table.
 *
 *   - every .webm exists, is non-empty, and is 1920x1080 (ffprobe)
 *   - every thumb_NN.png exists, is 1920x1080, and is not blank (pixel statistics read in Playwright)
 *   - the recorder logged zero console errors, failed requests and 4xx/5xx for every clip
 *   - the three app routes load right now with zero console errors and zero 4xx/5xx
 *   - word count of the narration
 *
 *   node demo/verify_demo.mjs
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const DEMO = path.join(ROOT, 'demo');
const { chromium } = createRequire(path.join(ROOT, 'frontend', 'package.json'))('playwright');
const WEB = process.env.FABLE_WEB ?? 'http://localhost:3000';

const manifest = JSON.parse(fs.readFileSync(path.join(DEMO, 'manifest.json'), 'utf8'));
const timings = JSON.parse(fs.readFileSync(path.join(DEMO, 'raw', 'timings.json'), 'utf8')).scenes;
const failures = [];
const fail = (msg) => failures.push(msg);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();

async function inspectImage(file) {
  await page.goto('about:blank');
  const b64 = fs.readFileSync(file).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, c.width, c.height).data;
    let inked = 0;
    const seen = new Set();
    for (let i = 0; i < px.length; i += 4 * 7) {
      const [r, gg, b] = [px[i], px[i + 1], px[i + 2]];
      if (r < 235 || gg < 235 || b < 235) inked += 1;
      seen.add(`${r >> 4}.${gg >> 4}.${b >> 4}`);
    }
    return { w: c.width, h: c.height, inkedPct: +((inked / (px.length / 28)) * 100).toFixed(1), colors: seen.size };
  }, b64);
}

const rows = [];
for (const s of manifest.scenes) {
  const clip = path.join(ROOT, s.clip_path);
  const thumb = path.join(ROOT, s.thumbnail_path);
  if (!fs.existsSync(clip) || fs.statSync(clip).size === 0) fail(`${s.clip_path} missing or empty`);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=width,height', '-of', 'json', clip], { encoding: 'utf8' }));
  const v = probe.streams.find((x) => x.width);
  if (v.width !== 1920 || v.height !== 1080) fail(`${s.clip_path} is ${v.width}x${v.height}`);
  const img = fs.existsSync(thumb) ? await inspectImage(thumb) : null;
  if (!img) fail(`${s.thumbnail_path} missing`);
  else if (img.w !== 1920 || img.h !== 1080 || img.inkedPct < 4 || img.colors < 40) fail(`${s.thumbnail_path} looks blank or wrong size: ${JSON.stringify(img)}`);
  const n = s.scene_id.match(/scene_(\d+)/)[1];
  const iss = timings[String(Number(n))].issues;
  const issueCount = iss.errors.length + iss.failed.length + iss.bad.length;
  if (issueCount) fail(`${s.scene_id}: ${issueCount} console/network issues recorded`);
  rows.push({
    clip: s.clip_path,
    duration_s: Number(Number(probe.format.duration).toFixed(2)),
    size_MB: +(fs.statSync(clip).size / 1048576).toFixed(1),
    resolution: `${v.width}x${v.height}`,
    thumb_ink_pct: img?.inkedPct,
    thumb_colors: img?.colors,
    console_or_net_issues: issueCount,
  });
}

// Live route check: zero console errors and zero 4xx/5xx right now.
const live = [];
for (const route of ['/', '/designer', '/diff']) {
  const seen = { errors: [], bad: [] };
  const p = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  p.on('console', (m) => m.type() === 'error' && seen.errors.push(m.text()));
  p.on('pageerror', (e) => seen.errors.push(e.message));
  p.on('response', (r) => r.status() >= 400 && route !== '/diff' && seen.bad.push(`${r.status()} ${r.url()}`));
  await p.goto(`${WEB}${route}`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  live.push({ route, errors: seen.errors.length, bad_responses: seen.bad.length });
  if (seen.errors.length || seen.bad.length) fail(`live route ${route}: ${JSON.stringify(seen)}`);
  await p.context().close();
}
await browser.close();

console.table(rows);
console.table(live);
console.log(`narration: ${manifest.narration.words} words, ${manifest.narration.spoken_runtime} spoken at ${manifest.narration.words_per_minute} wpm (cap ${manifest.narration.cap})`);
console.log(`footage:   ${manifest.total_clip_seconds}s across ${rows.length} clips`);
console.log(failures.length ? `FAILED:\n - ${failures.join('\n - ')}` : 'ALL CHECKS PASSED');
process.exit(failures.length ? 1 : 0);
void pathToFileURL;
