#!/usr/bin/env node
/*
 * Project FABLE demo recorder.
 *
 * Records six 1920x1080 clips with Playwright against the running app (web :3000, API :8000):
 *   01_hero_3d  02_arena_story_replay  03_state_flow_map  04_fault_lab_designer
 *   05_comparison_report_diff  06_kiro_power_and_specs
 * plus one peak-moment screenshot per clip (thumb_01.png ... thumb_06.png) in demo/raw/.
 *
 * Usage (from the repo root, with `uv run uvicorn backend.api.main:app --port 8000` and
 * `npm --prefix frontend run dev` already running):
 *
 *   node demo/record_demo.mjs            # all six scenes
 *   ONLY=4,5 node demo/record_demo.mjs   # a subset
 *   HEADED=1 node demo/record_demo.mjs   # watch it happen
 *
 * Playwright is resolved from frontend/node_modules, so nothing extra is installed.
 * The app code is never touched: the Next.js dev indicator is hidden with an injected style,
 * and a cursor dot is drawn by an injected overlay because video capture omits the real cursor.
 *
 * Output: demo/raw/*.webm, demo/raw/thumb_NN.png, demo/raw/timings.json (script timing marks,
 * ffprobe durations, and the console/network issues seen per scene).
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'demo', 'raw');
const { chromium } = createRequire(path.join(ROOT, 'frontend', 'package.json'))('playwright');

const WEB = process.env.FABLE_WEB ?? 'http://localhost:3000';
const API = process.env.FABLE_API ?? 'http://localhost:8000';
const SIZE = { width: 1920, height: 1080 };
const ONLY = (process.env.ONLY ?? '1,2,3,4,5,6').split(',').map((s) => Number(s.trim()));
const DEBUG = process.env.DEBUG === '1';
const STATE_FILE = path.join(RAW, '_state.json');
const TIMINGS_FILE = path.join(RAW, 'timings.json');

fs.mkdirSync(RAW, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);

/* ---------------------------------------------------------------- page helpers */

const OVERLAY_INIT = () => {
  // Hide the Next.js dev indicator and error badge so nothing covers a control.
  const style = document.createElement('style');
  style.textContent = 'nextjs-portal{display:none!important}*{caret-color:transparent}';
  const attach = () => {
    document.head.appendChild(style);
    // A visible cursor: video capture does not include the system pointer.
    const dot = document.createElement('div');
    dot.id = '__demo_cursor';
    dot.style.cssText =
      'position:fixed;left:0;top:0;width:26px;height:26px;margin:-3px 0 0 -3px;z-index:2147483647;pointer-events:none;' +
      'transform:translate(-100px,-100px);transition:none;filter:drop-shadow(0 2px 3px rgba(15,23,42,.35))';
    dot.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><path d="M4 3l16 7.2-6.6 2.2-2.4 6.8L4 3z" fill="#fff" stroke="#0F172A" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(dot);
    window.addEventListener(
      'mousemove',
      (e) => {
        dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      },
      { passive: true },
    );
    window.addEventListener('mousedown', () => (dot.style.scale = '0.82'), { passive: true });
    window.addEventListener('mouseup', () => (dot.style.scale = '1'), { passive: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach);
  else attach();
};

/** Console errors, uncaught exceptions, failed requests and 4xx/5xx responses seen during a scene. */
function watch(page) {
  const seen = { errors: [], failed: [], bad: [] };
  page.on('console', (m) => m.type() === 'error' && seen.errors.push(m.text()));
  page.on('pageerror', (e) => seen.errors.push(e.message));
  page.on('requestfailed', (r) => {
    const reason = r.failure()?.errorText ?? '';
    if (reason !== 'net::ERR_ABORTED') seen.failed.push(`${r.method()} ${r.url()} ${reason}`);
  });
  page.on('response', (r) => r.status() >= 400 && seen.bad.push(`${r.status()} ${r.url()}`));
  return seen;
}

const cursor = { x: 960, y: 540 };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Glides the pointer along an eased straight line, so hovers read as a human hand. */
async function glide(page, x, y, ms = 700) {
  const from = { ...cursor };
  // Time-based, so a glide takes `ms` even when the recorder makes each mouse.move slow.
  const start = Date.now();
  let t = 0;
  while (t < 1) {
    t = Math.min(1, (Date.now() - start) / ms);
    const k = ease(t);
    await page.mouse.move(from.x + (x - from.x) * k, from.y + (y - from.y) * k);
  }
  cursor.x = x;
  cursor.y = y;
}

async function centerOf(locator) {
  let box = await locator.boundingBox({ timeout: 30_000 });
  const inView = (b) => b && b.y >= 0 && b.y + b.height <= SIZE.height && b.x >= 0 && b.x + b.width <= SIZE.width;
  if (!inView(box)) {
    await locator.scrollIntoViewIfNeeded(); // a rail card or drawer row can sit outside its scroller
    box = await locator.boundingBox();
  }
  if (!box) throw new Error('element has no box');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}
async function hover(page, locator, ms = 700, dx = 0, dy = 0) {
  const c = await centerOf(locator);
  await glide(page, c.x + dx, c.y + dy, ms);
}

async function click(page, locator, ms = 700) {
  await hover(page, locator, ms);
  await sleep(70);
  await page.mouse.down();
  await sleep(50);
  await page.mouse.up();
  await sleep(60);
}

async function scrollTo(page, y, ms = 1400) {
  await page.evaluate(
    ([target, dur]) =>
      new Promise((resolve) => {
        const start = window.scrollY;
        const delta = target - start;
        const t0 = performance.now();
        const e = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        const frame = (now) => {
          const t = Math.min(1, (now - t0) / dur);
          window.scrollTo({ top: start + delta * e(t), behavior: 'instant' });
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      }),
    [Math.max(0, Math.round(y)), ms],
  );
}

/** Smooth-scrolls so the element's top edge sits `offset` px below the viewport top. */
async function scrollToEl(page, locator, offset = 110, ms = 1400) {
  await locator.waitFor({ state: 'attached' });
  const top = await locator.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await scrollTo(page, top - offset, ms);
}

async function snap(page, name) {
  if (DEBUG) await page.screenshot({ path: path.join(RAW, `_dbg_${name}.png`) });
}

/* ---------------------------------------------------------------- scene harness */

async function openScene(browser, id, { storageState, init } = {}) {
  const context = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: 1,
    recordVideo: { dir: 'demo/raw', size: SIZE },
    ...(storageState ? { storageState } : {}),
  });
  await context.addInitScript(OVERLAY_INIT);
  if (init) await context.addInitScript(init.fn, init.arg);
  const page = await context.newPage();
  const t0 = Date.now();
  const marks = {};
  const mark = (label) => {
    marks[label] = +((Date.now() - t0) / 1000).toFixed(2);
    return marks[label];
  };
  const seen = watch(page);
  cursor.x = 960;
  cursor.y = 560;
  return { id, context, page, mark, marks, seen, t0 };
}

async function closeScene(scene, file) {
  const { page, context, marks, t0, seen } = scene;
  const video = page.video();
  const elapsed = +((Date.now() - t0) / 1000).toFixed(2);
  await page.close();
  const untrimmed = path.join(RAW, '_untrimmed', file);
  fs.mkdirSync(path.dirname(untrimmed), { recursive: true });
  await video.saveAs(untrimmed);
  await video.delete();
  await context.close();
  // Cut the page-load lead-in (blank frames before the first real composition) and re-encode crisp.
  const lead = Math.max(0, (marks.ready ?? 0) - 0.2);
  execFileSync(
    'ffmpeg',
    ['-y', '-v', 'error', '-ss', lead.toFixed(2), '-i', untrimmed, '-c:v', 'libvpx-vp9', '-crf', '22', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-pix_fmt', 'yuv420p', '-an', path.join(RAW, file)],
    { stdio: 'inherit' },
  );
  return { file, script_seconds: elapsed, lead_in_trimmed_sec: +lead.toFixed(2), marks, issues: seen };
}
async function peak(scene, name) {
  const { page, mark } = scene;
  await page.screenshot({ path: path.join(RAW, name) });
  return mark(`peak:${name}`);
}

/* ---------------------------------------------------------------- shared run state */

/** Starts a real paired run through the API and waits until both runs are finished and comparable. */
async function startPairViaApi() {
  const body = await (await fetch(`${API}/api/runs/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
  for (let i = 0; i < 120; i += 1) {
    if ((await fetch(`${API}/api/runs/${body.run_id}/compare`)).ok) return body;
    await sleep(1000);
  }
  throw new Error('paired run did not finish');
}

async function ensurePair(state) {
  if (state.pair) {
    const res = await fetch(`${API}/api/runs/${state.pair.run_id}/compare`);
    if (res.ok) return state.pair;
  }
  const start = await startPairViaApi();
  state.pair = { run_id: start.run_id, paired_run_id: start.paired_run_id };
  return state.pair;
}

const arenaUrl = (pair, extra = '') => `${WEB}/?run=${pair.run_id}&pair=${pair.paired_run_id}${extra}`;
const heroReady = (page) => page.waitForSelector('[data-hero-ready="true"]', { timeout: 30_000 });
const transport = (page) => page.getByRole('group', { name: 'Replay controls' }).filter({ visible: true });
const rail = (page) => page.getByRole('navigation', { name: 'Scenarios' }).filter({ visible: true });

/** Seeds the run history the app writes on launch, for scenes recorded without a launch before them. */
const seedHistory = {
  fn: ([a, b]) => {
    if (window.localStorage.getItem('fable.runs.v1')) return;
    const entry = (id, other, variant) => ({
      run_id: id,
      paired_run_id: other,
      variant,
      seed: 1337,
      mode: 'deterministic',
      chaos_rate: 0,
      scenario_ids: null,
      mutation: null,
      launched_at: new Date().toISOString(),
    });
    window.localStorage.setItem('fable.runs.v1', JSON.stringify([entry(a, b, 'baseline'), entry(b, a, 'hardened')]));
  },
};

/* ---------------------------------------------------------------- scenes */

/** 01: idle hero, glide over the 3D lattice for live tooltips, scroll the bento and tracks, back to the CTA. */
async function scene1(browser) {
  const s = await openScene(browser, 1);
  const { page, mark } = s;
  await page.goto(`${WEB}/`);
  await heroReady(page);
  await page.mouse.move(cursor.x, cursor.y);
  mark('ready');
  await sleep(1500); // the opening composition, untouched

  // Sweep an ellipse over the lattice; pause on a handful of spheres where the cursor turns to a pointer.
  const box = await page.locator('[data-hero-mode] canvas').boundingBox();
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5 + 50; // the ring sits a little below the canvas center
  const rx = box.width * 0.46;
  const ry = box.height * 0.235;
  await glide(page, cx + rx, cy, 900);
  let hits = 0;
  let lastHit = -2000;
  const t0 = Date.now();
  let iters = 0;
  for (let a = 0; a <= Math.PI * 2.3 && hits < 3; a += 0.06) {
    const x = cx + rx * Math.cos(a);
    const y = cy + ry * Math.sin(a);
    iters += 1;
    await page.mouse.move(x, y);
    cursor.x = x;
    cursor.y = y;
    const onSphere = await page.evaluate(() => document.body.style.cursor === 'pointer');
    if (onSphere && Date.now() - lastHit > 1400) {
      hits += 1;
      lastHit = Date.now();
      await sleep(750);
      if (hits === 2) await peak(s, 'thumb_01.png');
      if (Date.now() - t0 > 14_000) break;
    }
  }
  mark(`tooltips_${hits}_iters_${iters}`);
  if (hits === 0) throw new Error('scene 1: pointer never landed on a sphere');
  await glide(page, 640, 560, 600);
  await sleep(300);

  // Scroll to the bento cards, then the four tracks, then back to the launch button.
  await scrollToEl(page, page.locator('#how-title'), 120, 1100);
  mark('how_it_works');
  await hover(page, page.locator('#how-title'), 400, 300, 260);
  await sleep(1000);
  await scrollToEl(page, page.locator('#tracks-title'), 120, 1100);
  mark('tracks');
  await sleep(1200);
  await scrollTo(page, 0, 1100);
  await hover(page, page.getByRole('button', { name: 'Launch 20-Scenario Crash Test' }), 600);
  mark('cta');
  await sleep(800);
  return closeScene(s, '01_hero_3d.webm');
}

/** 02: launch from the CTA, watch the head-to-head race, inspect S01, jump to the end, open the P5-P8 proof. */
async function scene2(browser, state) {
  // Chrome's 1080p screencast starves the live stream on this machine: a run launched during recording
  // never finished buffering. So the pair is started through the same API call the button makes, just
  // before the clip, and the button click is answered with that pair's real start response.
  const pre = await startPairViaApi();
  const s = await openScene(browser, 2);
  const { page, mark } = s;
  await page.route('**/api/runs/start', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(pre) })
      : route.continue(),
  );
  await page.goto(`${WEB}/`);
  await heroReady(page);
  await page.mouse.move(cursor.x, cursor.y);
  mark('ready');
  await sleep(900);
  await click(page, page.getByRole('button', { name: 'Launch 20-Scenario Crash Test' }), 900);
  await page.waitForURL(/\?run=run-\d+&pair=run-\d+/);
  mark('arena_open');
  const params = new URL(page.url()).searchParams;
  state.pair = { run_id: params.get('run'), paired_run_id: params.get('pair') };

  await page.getByRole('radio', { name: 'Story Replay' }).waitFor();
  await hover(page, page.getByRole('region', { name: 'Live scoreboard' }), 900);
  await sleep(3800); // the scoreboard climbs while early scenarios replay at 4x
  mark('scoreboard_climbing');
  await snap(page, 's2_race');

  // Pause the race first, then jump to S01 (hidden resort fee) so the playhead cannot run past it.
  const pause = transport(page).getByRole('button', { name: 'Pause' });
  if (await pause.count()) await click(page, pause, 700);
  await click(page, rail(page).getByRole('button', { name: /^S01\b/ }), 800);
  await sleep(900);
  await snap(page, 's2_s01');

  // Step through S01's turns: Naive v1 hits the Sandbox Shield, Hardened v2 recovers.
  const turns = page.getByRole('radiogroup', { name: 'Turns of S01' }).getByRole('radio');
  await scrollTo(page, 330, 1100);
  const n = await turns.count();
  for (const i of [3, 4, n - 1]) {
    await click(page, turns.nth(i), 480);
    await sleep(i === n - 1 ? 1500 : 900);
  }
  await peak(s, 'thumb_02.png'); // t6: Naive v1 escalated at 0.557, Hardened v2 reliable at 0.971
  mark('s01_turns');
  await scrollTo(page, 0, 900);
  // The stream is buffered for replay; hold here until both runs are fully recorded.
  await page.getByTestId('live-pill').filter({ visible: true }).filter({ hasText: /Recorded Run/ }).waitFor({ timeout: 60_000 });

  // Jump to the end for the final tally, then open the P5-P8 proof sheet.
  await click(page, transport(page).getByRole('button', { name: 'Jump to end' }), 700);
  await sleep(1300);
  mark('end_tally');
  const proof = page.getByRole('button', { name: /^Proof Verified/ });
  await proof.waitFor({ timeout: 45_000 }).catch(async (e) => {
    console.log('proof pill state:', await page.getByTestId('live-pill').filter({ visible: true }).allInnerTexts(), await page.locator('button').filter({ hasText: /Proof|Verifying/ }).allInnerTexts());
    await page.screenshot({ path: path.join(RAW, '_dbg_proof_fail.png') });
    throw e;
  });
  await click(page, proof, 800);
  const sheet = page.getByRole('dialog', { name: /Proof of record/ });
  await sheet.waitFor();
  mark('proof_open');
  await sleep(900);
  await hover(page, sheet.getByRole('region', { name: /P5/ }), 600);
  await sleep(1700);
  await hover(page, sheet.getByRole('region', { name: /P7/ }), 700);
  await sleep(1100);
  await snap(page, 's2_proof');
  await page.keyboard.press('Escape');
  await sleep(450);
  mark('proof_closed');

  // Keep the storage so scene 5 can open /diff with this device's real run history.
  await s.context.storageState({ path: path.join(RAW, '_storage.json') });
  return closeScene(s, '02_arena_story_replay.webm');
}

/** 03: State Flow Map, path toggles, a turn transition, the Engineering Trace drawer with raw JSON. */
async function scene3(browser, state) {
  const pair = await ensurePair(state);
  const s = await openScene(browser, 3);
  const { page, mark } = s;
  await page.goto(arenaUrl(pair, '&step=0&speed=16'));
  await page.getByRole('radio', { name: 'State Flow Map' }).waitFor();
  await page.getByRole('article', { name: /^Naive Agent v1 in S\d+$/ }).waitFor();
  await page.mouse.move(cursor.x, cursor.y);
  mark('ready');
  await sleep(300);
  await click(page, page.getByRole('radio', { name: 'State Flow Map' }), 450);
  const canvas = page.getByTestId('state-flow-canvas');
  await canvas.waitFor();
  mark('map_open');
  await sleep(2000); // both agents draw their paths as the run replays at 16x
  await snap(page, 's3_map_drawing');
  await click(page, transport(page).getByRole('button', { name: 'Jump to end' }), 450);
  await hover(page, canvas, 500, 0, -20);
  await sleep(300);
  await peak(s, 'thumb_03.png');

  const paths = page.getByRole('radiogroup', { name: 'Paths shown' });
  await click(page, paths.getByRole('radio', { name: 'Naive agent v1 only' }), 400);
  await sleep(700);
  await click(page, paths.getByRole('radio', { name: 'Hardened agent v2 only' }), 400);
  await sleep(700);
  await click(page, paths.getByRole('radio', { name: 'Both' }), 400);
  await sleep(200);
  mark('toggles_done');

  // A turn transition: pick S01 (its card scrolls into view in the rail) and step forward.
  await click(page, rail(page).getByRole('button', { name: /^S01\b/ }), 450);
  await sleep(300);
  for (let i = 0; i < 1; i += 1) {
    await click(page, transport(page).getByRole('button', { name: 'Step forward' }), 400);
    await sleep(500);
  }
  await snap(page, 's3_step');
  mark('stepped');

  // Engineering Trace drawer: persisted seq events and expandable raw JSON.
  await click(page, page.getByRole('button', { name: /Trace & Faults/ }), 450);
  const drawer = page.getByRole('dialog', { name: /Engineering Trace/ });
  await drawer.waitFor();
  await sleep(500);
  await click(page, drawer.locator('button[aria-label^="Raw JSON"]').filter({ visible: true }).nth(1), 450);
  mark('trace_json');
  await sleep(1500);
  await snap(page, 's3_trace');
  await page.keyboard.press('Escape');
  await sleep(400);
  return closeScene(s, '03_state_flow_map.webm');
}
/** 04: Fault Lab: browse the tracks, preview a fault schedule, set intensity 5 and chaos 0.25. */
async function scene4(browser) {
  const s = await openScene(browser, 4);
  const { page, mark } = s;
  await page.goto(`${WEB}/designer`);
  await page.getByRole('heading', { name: 'Pick your disasters' }).waitFor();
  await page.mouse.move(cursor.x, cursor.y);
  mark('ready');
  await sleep(600);

  const filter = page.getByRole('radiogroup', { name: 'Filter by track' });
  for (const name of [/Budget Traps/, /Mid-Flight Chaos/, /Prompt Injections/, /Tool Outages/]) {
    await click(page, filter.getByRole('radio', { name }), 380);
    await sleep(450);
  }

  // Preview a scenario that has faults: its schedule fills in on the right.
  await scrollTo(page, 260, 800);
  await click(page, page.getByRole('button', { name: /^S06\b/ }), 600);
  await sleep(1100);
  await snap(page, 's4_s06');

  // Mission Control sliders: keyboard steps, so the live preview updates one notch at a time.
  const mission = page.getByRole('complementary', { name: 'Mission Control' });
  const slider = page.getByLabel('Mutation intensity', { exact: true });
  await scrollToEl(page, slider, 420, 800);
  await hover(page, slider, 500);
  await slider.focus();
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('ArrowRight');
    await sleep(170);
  }
  await page.getByText(/^\d+ of \d+ ops applied$/).waitFor({ timeout: 15_000 });
  mark('intensity_5');
  await sleep(800);
  const chaos = page.getByLabel('Chaos rate', { exact: true });
  await hover(page, chaos, 500);
  await chaos.focus();
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('ArrowRight');
    await sleep(170);
  }
  await page.getByText(/^Each turn has a 25% chance of a random outage/).waitFor();
  mark('chaos_025');
  await sleep(500);

  // The preview: fault schedule up top, Before -> After coverage below.
  await scrollToEl(page, page.getByRole('region', { name: 'Fault schedule preview' }), 130, 800);
  await sleep(1100);
  await peak(s, 'thumb_04.png');
  await scrollToEl(page, page.getByRole('region', { name: 'Coverage' }), 330, 900);
  await hover(page, page.getByRole('region', { name: 'Coverage' }), 500);
  await sleep(800);
  await snap(page, 's4_coverage');
  mark('coverage');
  void mission;
  return closeScene(s, '04_fault_lab_designer.webm');
}

/** 05: /diff auto-loads the newest paired run: verdict bento, chart hover, report card, S19 row, S14 notch, coverage. */
async function scene5(browser, state) {
  const pair = await ensurePair(state);
  const storage = path.join(RAW, '_storage.json');
  const s = await openScene(browser, 5, fs.existsSync(storage) ? { storageState: storage } : { init: { ...seedHistory, arg: [pair.run_id, pair.paired_run_id] } });
  const { page, mark } = s;
  await page.goto(`${WEB}/diff`);
  await page.waitForURL(/\/diff\?base=run-\d+&hard=run-\d+/);
  const overall = page.getByRole('region', { name: 'Overall reliability score' });
  await overall.getByText('0.953').waitFor({ timeout: 25_000 });
  await page.getByRole('region', { name: 'Five dimensions of reliability' }).locator('.recharts-bar-rectangle').first().waitFor({ timeout: 25_000 });
  await page.mouse.move(cursor.x, cursor.y);
  mark('ready');
  await sleep(1100);
  await hover(page, overall, 600);
  await sleep(900);
  await hover(page, page.getByRole('region', { name: 'Reliable scenarios' }), 600);
  await sleep(900);
  await hover(page, page.getByRole('region', { name: 'Blocked dangerous actions' }), 600);
  await sleep(1600);
  await peak(s, 'thumb_05.png');
  mark('verdict_bento');

  // Hover across the five-dimension chart.
  const chart = page.getByRole('region', { name: 'Five dimensions of reliability' });
  await scrollToEl(page, chart, 100, 1000);
  await chart.locator('.recharts-bar-rectangle').first().waitFor();
  const bars = chart.locator('.recharts-bar-rectangle');
  for (const i of [0, 3, 6, 8]) {
    await hover(page, bars.nth(i), 420, -80, 0);
    await sleep(380);
  }
  mark('chart_hover');
  await sleep(500);

  // Report card: expand S19, the biggest gap, then show the Replay in Arena link.
  const card = page.getByRole('region', { name: 'Scenario report card' });
  const s19 = card.getByRole('button', { name: /^S19\b/ });
  await scrollToEl(page, s19, 160, 1200);
  await click(page, s19, 500);
  await page.locator('#report-S19').waitFor();
  await sleep(800);
  await scrollTo(page, (await page.evaluate(() => window.scrollY)) + 380, 900);
  await sleep(400);
  const replay = page.getByRole('link', { name: 'Replay S19 in Arena' });
  await replay.scrollIntoViewIfNeeded();
  await hover(page, replay, 600);
  await sleep(1300);
  mark('s19_row');

  // Back up the page to the honest S14 amber notch.
  const s14 = card.getByRole('button', { name: /^S14\b/ });
  await scrollToEl(page, s14, 320, 1200);
  await hover(page, s14, 500);
  await sleep(1500);
  mark('s14_notch');

  // Mutation coverage at the end of the page.
  await scrollTo(page, await page.evaluate(() => document.documentElement.scrollHeight), 1500);
  await sleep(2500);
  mark('mutation_coverage');
  return closeScene(s, '05_comparison_report_diff.webm');
}

/** 06: animated walkthrough of demo/kiro_showcase.html (verbatim snapshots of .kiro/, the Hypothesis run and the Power). */
async function scene6(browser) {
  const s = await openScene(browser, 6);
  const { page, mark } = s;
  await page.goto(pathToFileURL(path.join(ROOT, 'demo', 'kiro_showcase.html')).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('[data-ready="true"]');
  await page.mouse.move(cursor.x, cursor.y);
  mark('ready');
  const slides = await page.locator('section.slide').count();
  for (let i = 0; i < slides; i += 1) {
    const slide = page.locator('section.slide').nth(i);
    if (i > 0) await scrollToEl(page, slide, 0, 1200);
    mark(`slide_${i + 1}`);
    await page.evaluate((n) => window.__showcase?.enter(n), i);
    await hover(page, slide.locator('.focus').first(), 900, -40, 0).catch(() => {});
    const dwell = Number((await slide.getAttribute('data-dwell')) ?? 5000);
    await sleep(Math.round(dwell * 0.55));
    if (i === 1) await peak(s, 'thumb_06.png'); // the Hypothesis table fully drawn
    await sleep(Math.round(dwell * 0.45));
  }
  return closeScene(s, '06_kiro_power_and_specs.webm');
}
/* ---------------------------------------------------------------- main */

function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=width,height,r_frame_rate,codec_name', '-of', 'json', file], { encoding: 'utf8' });
  const j = JSON.parse(out);
  const v = j.streams.find((x) => x.width);
  return { duration_sec: +Number(j.format.duration).toFixed(2), width: v.width, height: v.height, codec: v.codec_name, bytes: fs.statSync(file).size };
}

async function main() {
  const state = readJson(STATE_FILE, {});
  const timings = readJson(TIMINGS_FILE, { scenes: {} });
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: !process.env.HEADED,
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
  });

  // Warm the dev server so no clip records a cold route compile.
  const warm = await browser.newContext({ viewport: SIZE });
  const wp = await warm.newPage();
  // Routes, then the arena's lazy chunks (map view) on the benchmark pair, so no clip waits on a compile.
  const warmPaths = ['/', '/designer', '/diff', '/?run=run-0003&pair=run-0004&step=0&view=map', '/?run=run-0003&pair=run-0004&step=0'];
  for (const p of warmPaths) await wp.goto(`${WEB}${p}`, { waitUntil: 'networkidle' }).catch(() => {});
  await warm.close();

  const scenes = { 1: scene1, 2: scene2, 3: scene3, 4: scene4, 5: scene5, 6: scene6 };
  for (const n of ONLY) {
    process.stdout.write(`scene ${n} ... `);
    const result = await scenes[n](browser, state);
    const info = probe(path.join(RAW, result.file));
    timings.scenes[n] = { ...result, ...info };
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    fs.writeFileSync(TIMINGS_FILE, JSON.stringify(timings, null, 2));
    const issues = result.issues.errors.length + result.issues.failed.length + result.issues.bad.length;
    console.log(`${result.file} ${info.duration_sec}s ${info.width}x${info.height} issues=${issues}`);
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
