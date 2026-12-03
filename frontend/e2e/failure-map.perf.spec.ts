import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/*
 * Task 4.3: the Failure Map holds the frame budget while a full paired run plays at 4x.
 *
 * Two passes over the same run, because a measuring harness must not be part of the measurement:
 *
 *  1. Pacing: a bare requestAnimationFrame sampler plus passive PerformanceObservers (long tasks,
 *     long animation frames, layout shift). Nothing else runs in the page.
 *  2. Audit: polls `document.getAnimations()` and the ring elements through playback to prove the
 *     contract (only transform, opacity and clip-path animate; one ring per node; rings are removed
 *     on animationend). It forces style work, so it makes no timing claims.
 *
 * Requires the backend and a production build; see playwright.config.ts.
 */

const API = 'http://localhost:8001';
const COMPOSITE_ONLY = new Set(['transform', 'opacity', 'clipPath', 'clip-path', 'offset', 'easing', 'composite', 'computedOffset']);

interface Pacing {
  frames: number[];
  longTasks: number[];
  loaf: number;
  shiftTotal: number;
  shifts: { value: number; sources: string[] }[];
}

interface Audit {
  properties: string[];
  ringsSeen: number;
  maxRingsOnOneNode: number;
  dotCircles: number;
}

async function startPairedRun(request: APIRequestContext) {
  const res = await request.post(`${API}/api/runs/start`, { data: {} });
  expect(res.ok()).toBe(true);
  return (await res.json()) as { run_id: string; paired_run_id: string };
}

async function installPacingSampler(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __pace: Pacing; __on: boolean };
    w.__pace = { frames: [], longTasks: [], loaf: 0, shiftTotal: 0, shifts: [] };
    w.__on = false;
    let last = 0;
    const loop = (t: number) => {
      if (w.__on && last) w.__pace.frames.push(t - last);
      last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    const watch = (type: string, fn: (entries: PerformanceEntryList) => void) => {
      try {
        new PerformanceObserver((list) => fn(list.getEntries())).observe({ type, buffered: false } as PerformanceObserverInit);
      } catch {
        /* entry type unsupported */
      }
    };
    watch('longtask', (entries) => {
      if (w.__on) for (const e of entries) w.__pace.longTasks.push(e.duration);
    });
    watch('long-animation-frame', (entries) => {
      if (w.__on) w.__pace.loaf += entries.length;
    });
    watch('layout-shift', (entries) => {
      if (!w.__on) return;
      for (const e of entries as unknown as { value: number; hadRecentInput: boolean; sources: { node?: Node }[] }[]) {
        if (e.hadRecentInput) continue;
        w.__pace.shiftTotal += e.value;
        w.__pace.shifts.push({
          value: e.value,
          sources: e.sources.map((s) => (s.node instanceof Element ? `${s.node.tagName.toLowerCase()}.${String(s.node.className).slice(0, 40)}` : 'removed')),
        });
      }
    });
  });
}

async function installAudit(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __audit: Audit; __on: boolean };
    w.__audit = { properties: [], ringsSeen: 0, maxRingsOnOneNode: 0, dotCircles: 0 };
    w.__on = false;
    setInterval(() => {
      if (!w.__on) return;
      const props = new Set(w.__audit.properties);
      for (const a of document.getAnimations()) {
        if (a instanceof CSSTransition) props.add(a.transitionProperty.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()));
        for (const frame of (a.effect as KeyframeEffect | null)?.getKeyframes() ?? []) {
          for (const key of Object.keys(frame)) props.add(key);
        }
      }
      w.__audit.properties = [...props];
      w.__audit.ringsSeen = Math.max(w.__audit.ringsSeen, document.querySelectorAll('.fsm-ring').length);
      w.__audit.dotCircles = Math.max(w.__audit.dotCircles, document.querySelectorAll('.react-flow__edge circle').length);
      for (const node of document.querySelectorAll('.fsm-node')) {
        w.__audit.maxRingsOnOneNode = Math.max(w.__audit.maxRingsOnOneNode, node.querySelectorAll('.fsm-ring').length);
      }
    }, 30);
  });
}

async function playToEnd(page: Page, run: { run_id: string; paired_run_id: string }) {
  await page.goto(`/?run=${run.run_id}&pair=${run.paired_run_id}&step=0&speed=4&panel=ledger`);
  await expect(page.getByRole('status')).toContainText(/Stream complete|Replay complete/, { timeout: 30_000 });
  await expect(page.locator('.react-flow__node')).toHaveCount(14);
  await expect(page.locator('.react-flow__edge')).toHaveCount(29);
  // Let layout and fonts settle, then measure only the playback.
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    (window as unknown as { __on: boolean }).__on = true;
  });
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/Replay complete/, { timeout: 45_000 });
  const seconds = (Date.now() - t0) / 1000;
  await page.evaluate(() => {
    (window as unknown as { __on: boolean }).__on = false;
  });
  await page.waitForTimeout(400);
  return seconds;
}

const percentile = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
};

test.describe('failure map', () => {
  // Frame pacing on integrated graphics varies run to run (0-10% of frames over 25ms for one build).
  // One retry absorbs a noise spike; a real regression fails both attempts, and a pass on retry is
  // reported as flaky, so the noise stays visible.
  test.describe.configure({ retries: 1 });

  test('holds 60 fps while a full paired run plays at 4x', async ({ page, request }, info) => {
    const run = await startPairedRun(request);
    await installPacingSampler(page);
    const seconds = await playToEnd(page, run);
    const pace = await page.evaluate(() => (window as unknown as { __pace: Pacing }).__pace);

    const over25 = pace.frames.filter((d) => d > 25).length;
    const pct = (100 * over25) / pace.frames.length;
    const longest = Math.max(0, ...pace.longTasks);
    const report = {
      viewport: `${page.viewportSize()?.width}x${page.viewportSize()?.height}`,
      seconds: Number(seconds.toFixed(1)),
      frames: pace.frames.length,
      avgFps: Number((pace.frames.length / seconds).toFixed(1)),
      p50: Number(percentile(pace.frames, 0.5).toFixed(1)),
      p95: Number(percentile(pace.frames, 0.95).toFixed(1)),
      p99: Number(percentile(pace.frames, 0.99).toFixed(1)),
      max: Number(Math.max(...pace.frames).toFixed(1)),
      pctOver25ms: Number(pct.toFixed(2)),
      longTasks: pace.longTasks.length,
      longestTaskMs: Math.round(longest),
      longAnimationFrames: pace.loaf,
      cls: Number(pace.shiftTotal.toFixed(4)),
    };
    console.log(`[pacing ${info.project.name}] ${JSON.stringify(report)}`);
    await info.attach('pacing-report', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });

    // Budgets are set from measurement, not hope. On the reference machine (Intel UHD 620, Chrome,
    // 4x playback with the ledger open) the same build spans 0-8% of frames over 25ms from run to
    // run, while the layer-sharing regression this guards against sat at 14-30% and 44-52 fps.
    // So the gate is wide enough not to flake on that spread and tight enough to catch that class.
    expect(pace.frames.length, 'sampler collected frames').toBeGreaterThan(200);
    expect(percentile(pace.frames, 0.5), 'median frame (ms)').toBeLessThanOrEqual(17.5);
    expect(pace.frames.length / seconds, 'average frames per second').toBeGreaterThanOrEqual(53);
    expect(pct, '% of frames over 25ms').toBeLessThanOrEqual(10);
    // No sustained main-thread stall: at most two long tasks, none past 100ms.
    expect(pace.longTasks.length, 'long tasks (over 50ms)').toBeLessThanOrEqual(2);
    expect(longest, 'longest main-thread task (ms)').toBeLessThanOrEqual(100);
    expect(pace.shiftTotal, `layout shift ${JSON.stringify(pace.shifts.slice(0, 2))}`).toBeLessThanOrEqual(0.01);
  });

  test('animates only transform, opacity and clip-path, and its one-shot effects clean up', async ({ page, request }, info) => {
    test.skip(info.project.name !== 'lg-1440', 'the animation contract is viewport-independent; audited once');
    const run = await startPairedRun(request);
    await installAudit(page);
    await playToEnd(page, run);
    const audit = await page.evaluate(() => (window as unknown as { __audit: Audit }).__audit);
    const ringsLeft = await page.locator('.fsm-ring').count();
    console.log(`[audit ${info.project.name}] ${JSON.stringify({ ...audit, ringsLeftAfter: ringsLeft })}`);

    const offenders = audit.properties.filter((p) => !COMPOSITE_ONLY.has(p));
    expect(offenders, 'animated properties outside transform/opacity/clip-path').toEqual([]);
    expect(audit.properties, 'something actually animated').toContain('transform');
    expect(audit.ringsSeen, 'fault rings fired during the run').toBeGreaterThan(0);
    expect(audit.dotCircles, 'signal dots rode the edges').toBeGreaterThan(0);
    expect(audit.maxRingsOnOneNode, 'never more than one ring per node').toBeLessThanOrEqual(1);
    expect(ringsLeft, 'rings removed on animationend').toBe(0);
  });
});
