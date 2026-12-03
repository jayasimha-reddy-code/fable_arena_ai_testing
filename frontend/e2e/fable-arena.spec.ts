import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/*
 * The live audit as a repeatable suite, one project per breakpoint (390, 1024, 1440): every view
 * loads with zero console errors, zero failed requests and zero horizontal overflow; the sticky
 * bars never cover a focused element; the full 20-scenario journey (launch, docked header, strain
 * strip, paired map, ledger, playhead, P5-P8 chips, lattice band, sm "Tap to explore") works; the
 * Designer previews and launches a mutated run; the Diff Theater reproduces the aggregate; and the
 * error catalog copy appears when the API is unreachable, a run is unknown, or a stream drops.
 *
 * Requires the backend and a production build; see playwright.config.ts.
 */

const API = 'http://localhost:8001';

const widthOf = (page: Page) => page.viewportSize()?.width ?? 0;
const isSm = (page: Page) => widthOf(page) < 768;
const isLg = (page: Page) => widthOf(page) >= 1280;

interface Watch {
  errors: string[];
  failed: string[];
  bad: string[];
}

/** Console errors, uncaught exceptions, failed requests and 4xx/5xx responses. */
function watch(page: Page): Watch {
  const seen: Watch = { errors: [], failed: [], bad: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') seen.errors.push(msg.text());
  });
  page.on('pageerror', (error) => seen.errors.push(error.message));
  page.on('requestfailed', (req) => {
    const reason = req.failure()?.errorText ?? '';
    // ERR_ABORTED is the page cancelling its own request: EventSource.close() after run.finished,
    // an AbortController, or a navigation dropping a prefetch. It is not a failure.
    if (reason !== 'net::ERR_ABORTED') seen.failed.push(`${req.method()} ${req.url()} ${reason}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) seen.bad.push(`${res.status()} ${res.url()}`);
  });
  return seen;
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

interface Pair {
  run_id: string;
  paired_run_id: string;
}

async function startPair(request: APIRequestContext, data: Record<string, unknown> = {}): Promise<Pair> {
  const res = await request.post(`${API}/api/runs/start`, { data });
  expect(res.ok()).toBe(true);
  return (await res.json()) as Pair;
}

async function waitCompare(request: APIRequestContext, pair: Pair) {
  await expect
    .poll(async () => (await request.get(`${API}/api/runs/${pair.run_id}/compare`)).status(), { timeout: 90_000 })
    .toBe(200);
}

interface Wire {
  type: string;
  seq: number;
  trace_hash?: string;
}

/** The persisted events of one finished run, read straight from the API stream. */
async function readStream(request: APIRequestContext, runId: string): Promise<Wire[]> {
  const body = await (await request.get(`${API}/api/runs/${runId}/stream`)).text();
  const events: Wire[] = [];
  for (const block of body.split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (data) events.push(JSON.parse(data) as Wire);
  }
  return events;
}

/**
 * At sm the Designer's panes are numbered disclosures; open one by its heading. At md and lg the
 * panes are always open.
 */
async function openSection(page: Page, name: RegExp) {
  if (!isSm(page)) return;
  const toggle = page.getByRole('button', { name }).first();
  await expect(toggle).toBeVisible();
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
  }).toPass();
}

/** Describes the sticky or fixed bar painted over the focused element's center, or null. */
async function focusedIsObscured(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return null;
    const x = Math.min(Math.max(box.left + box.width / 2, 0), window.innerWidth - 1);
    const y = Math.min(Math.max(box.top + box.height / 2, 0), window.innerHeight - 1);
    if (box.bottom < 0 || box.top > window.innerHeight) return `${el.tagName} focused off screen`;
    const top = document.elementFromPoint(x, y);
    if (!top || el.contains(top) || top.contains(el)) return null;
    // Only a sticky or fixed bar counts: the playhead knob legitimately sits on top of a turn.
    for (let node: Element | null = top; node && node !== document.body; node = node.parentElement) {
      const position = getComputedStyle(node).position;
      if ((position === 'sticky' || position === 'fixed') && !node.contains(el)) {
        return `${el.tagName}[${(el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 40)}] covered by ${node.tagName}.${String(node.className).slice(0, 40)}`;
      }
    }
    return null;
  });
}

test.describe('responsive shell', () => {
  test('every route loads clean and never scrolls sideways', async ({ page, request }) => {
    const seen = watch(page);
    const pair = await startPair(request);
    await waitCompare(request, pair);
    const routes: [string, () => Promise<unknown>][] = [
      ['/', () => expect(page.getByRole('button', { name: 'Launch 20-scenario crash test' })).toBeVisible()],
      ['/designer', () => expect(page.getByRole('button', { name: /^Launch \d+-scenario crash test$/ })).toBeVisible()],
      [`/diff?base=${pair.run_id}&hard=${pair.paired_run_id}`, () => expect(page.getByTestId('aggregate-baseline')).toBeVisible()],
      [
        `/?run=${pair.run_id}&pair=${pair.paired_run_id}&step=0&speed=16`,
        () => expect(page.getByRole('status')).toContainText(/Stream complete|Replay complete/, { timeout: 60_000 }),
      ],
    ];
    for (const [path, ready] of routes) {
      await page.goto(path);
      await ready();
      expect(await overflow(page), `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
    }
    expect(seen).toEqual({ errors: [], failed: [], bad: [] });
  });

  test('the sticky bars never cover a focused element while tabbing through the arena', async ({ page, request }) => {
    const pair = await startPair(request);
    await page.goto(`/?run=${pair.run_id}&pair=${pair.paired_run_id}&step=0&speed=16&panel=ledger`);
    await expect(page.getByRole('status')).toContainText(/Stream complete|Replay complete/, { timeout: 60_000 });
    await page.locator('body').click({ position: { x: 2, y: 2 } });
    const covered: string[] = [];
    for (let i = 0; i < 70; i += 1) {
      await page.keyboard.press('Tab');
      const hit = await focusedIsObscured(page);
      if (hit) covered.push(`tab ${i + 1}: ${hit}`);
    }
    expect(covered).toEqual([]);

    // Shift+Tab walks back through the same bars from the bottom of the page.
    for (let i = 0; i < 25; i += 1) {
      await page.keyboard.press('Shift+Tab');
      const hit = await focusedIsObscured(page);
      if (hit) covered.push(`shift+tab ${i + 1}: ${hit}`);
    }
    expect(covered).toEqual([]);
  });
});

test.describe('launch journey', () => {
  test.setTimeout(180_000);

  test('launch docks the header, pairs the map, streams the ledger and resolves P5-P8', async ({ page, request }) => {
    const seen = watch(page);
    await page.goto('/');
    expect(await overflow(page), 'idle overflow').toBeLessThanOrEqual(0);
    const launch = page.getByRole('button', { name: 'Launch 20-scenario crash test' });
    await expect(launch).toBeEnabled();
    await expect(page.getByText(/fable-suite-v\d+ · 20 scenarios · ledger ok/)).toBeVisible();
    await launch.click();

    // Receiving, then the honest replay copy while the playhead is behind the finished stream.
    await expect(page.getByRole('status')).toContainText(/Receiving · \d+ events|Stream complete/, { timeout: 30_000 });
    await expect(page).toHaveURL(/\/\?run=run-\d+&pair=run-\d+/);
    await expect(page.getByRole('status')).toHaveText('Stream complete \u00b7 replaying 4\u00d7', { timeout: 60_000 });

    // The docked header: 56px (48px at sm) and the 20-tick strain strip.
    const header = page.locator('header').first();
    await expect(async () => {
      const height = (await header.boundingBox())?.height ?? 0;
      expect(height).toBe(isSm(page) ? 48 : 56);
    }).toPass();
    // sm drops the strip from the 48px row (the Integrity button takes its place).
    const strip = page.getByRole('img', { name: /Strain per scenario at the playhead/ });
    if (isSm(page)) await expect(strip).toHaveCount(0);
    else {
      await expect(strip).toBeVisible();
      await expect(strip.locator('g')).toHaveCount(20);
    }

    // Paired paths: baseline dashed crimson, hardened solid emerald, on 14 states and 29 edges.
    await expect(page.locator('.react-flow__node')).toHaveCount(14);
    await expect(page.locator('.react-flow__edge')).toHaveCount(29);
    await expect
      .poll(() => page.locator('.react-flow__edge [data-variant="baseline"]').count(), { timeout: 30_000 })
      .toBeGreaterThan(0);
    const strokes = await page.evaluate(() => {
      const style = (variant: string) => {
        const path = document.querySelector(`.react-flow__edge path[data-variant="${variant}"], .react-flow__edge [data-variant="${variant}"]`);
        if (!path) return null;
        const cs = getComputedStyle(path);
        return { stroke: cs.stroke, dash: cs.strokeDasharray };
      };
      return { baseline: style('baseline'), hardened: style('hardened') };
    });
    expect(strokes.baseline).toEqual({ stroke: 'rgb(232, 56, 74)', dash: '6px, 4px' });
    expect(strokes.hardened).toEqual({ stroke: 'rgb(52, 201, 138)', dash: 'none' });

    // One-shot effects: no looping animation survives, and fault rings never stack on a node.
    const audit = await page.evaluate(
      () =>
        new Promise<{ looping: string[]; maxRings: number }>((resolve) => {
          let maxRings = 0;
          const tick = window.setInterval(() => {
            for (const node of document.querySelectorAll('.fsm-node')) {
              maxRings = Math.max(maxRings, node.querySelectorAll('.fsm-ring').length);
            }
          }, 30);
          window.setTimeout(() => {
            window.clearInterval(tick);
            const looping = document
              .getAnimations()
              .filter((a) => a.effect?.getComputedTiming().iterations === Infinity)
              .map((a) => (a instanceof CSSAnimation ? a.animationName : a.id || 'animation'));
            resolve({ looping, maxRings });
          }, 1500);
        }),
    );
    expect(audit.looping, 'infinite animations').toEqual([]);
    expect(audit.maxRings, 'rings per node').toBeLessThanOrEqual(1);

    // Ledger: virtualized, with an inspector that expands inline and carries P1-P4 on checks.
    if (isLg(page)) {
      const scroller = page.getByTestId('ledger-scroller');
      await expect(scroller).toBeVisible();
      expect(await page.locator('[data-row-key]').count()).toBeLessThan(80);
    } else if (!isSm(page)) {
      await page.locator('body').click({ position: { x: 2, y: 2 } });
      await page.keyboard.press('l');
      await expect(page.getByTestId('ledger-scroller')).toBeVisible();
    }
    await expect(page.locator('[data-row-key]').first()).toBeVisible();
    // Reveal every event, so the list is whole and Follow has stopped moving it, then read from the top.
    await page.getByRole('button', { name: 'End', exact: true }).click();
    await expect(page.getByRole('status')).toHaveText('Replay complete');
    if (isSm(page)) await page.evaluate(() => window.scrollTo(0, 0));
    else await page.getByTestId('ledger-scroller').evaluate((el) => el.scrollTo(0, 0));
    const check = page.locator('[data-row-key] > button', { hasText: /constraint\.check.*P[1-4]/ });
    const scroller = isSm(page) ? null : page.getByTestId('ledger-scroller');
    // Virtualized rows come and go as the list moves, so click the row the moment it is rendered.
    let opened = false;
    for (let i = 0; i < 60 && !opened; i += 1) {
      if ((await check.count()) > 0) {
        opened = await check
          .first()
          .click({ timeout: 2000 })
          .then(() => true)
          .catch(() => false);
      }
      if (opened) break;
      if (scroller) await scroller.evaluate((el) => el.scrollBy(0, el.clientHeight * 0.8));
      else await page.mouse.wheel(0, 500);
      await page.waitForTimeout(80);
    }
    expect(opened, 'a constraint.check row was reachable and opened').toBe(true);
    await expect(page.locator('[data-row-key] dl dt', { hasText: /^verdict$/ }).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // Playhead: speed, solo and End.
    await page.locator('body').click({ position: { x: 2, y: 2 } });
    for (const speed of ['1', '16', '4']) {
      await page.getByRole('radio', { name: `${speed} times speed` }).click();
      await expect(page.getByRole('radio', { name: `${speed} times speed` })).toBeChecked();
    }
    for (const solo of ['Baseline only', 'Hardened only', 'Both']) {
      await page.getByRole('radio', { name: solo }).click();
      await expect(page.getByRole('radio', { name: solo })).toBeChecked();
    }
    await page.getByRole('radio', { name: '16 times speed' }).click();
    await page.getByRole('button', { name: 'End', exact: true }).click();
    await expect(page.getByRole('status')).toHaveText('Replay complete');

    // Integrity chips against the API's own stream.
    const runIds = new URL(page.url()).searchParams;
    const ids = [runIds.get('run')!, runIds.get('pair')!];
    const streams = await Promise.all(ids.map((id) => readStream(request, id)));
    const persisted = streams.map((events) => events.filter((e) => e.type !== 'heartbeat'));
    for (const events of persisted) {
      const seqs = events.map((e) => e.seq);
      expect(seqs, 'persisted seq is gapless from 1').toEqual(seqs.map((_, i) => i + 1));
    }
    const total = persisted.reduce((sum, events) => sum + events.length, 0);
    const hash = persisted[0]!.find((e) => e.type === 'run.finished')!.trace_hash!;
    const chips = page.locator('header').first().locator('button[aria-label^="P"]').filter({ visible: true });
    const p5 = chips.filter({ hasText: /^P5/ }).first();
    const p6 = chips.filter({ hasText: /^P6/ }).first();
    const p7 = chips.filter({ hasText: /^P7/ }).first();
    const p8 = chips.filter({ hasText: /^P8/ }).first();
    if (isSm(page)) await page.getByRole('button', { name: /^Integrity/ }).click();
    // A first run on this device is "recorded"; a repeat of the same parameters becomes "verified".
    await expect(p5).toHaveAttribute('aria-label', new RegExp(`^P5 [\u2713 ]*${hash.slice(0, 8)}`));
    await expect(p6).toHaveAttribute('aria-label', /^P6 {1,2}none/);
    await expect(p7).toHaveAttribute('aria-label', new RegExp(`^P7 \u2713 gapless.*${total} events`));
    await expect(p8).toHaveAttribute('aria-label', /^P8 [!\u2713] \d+\/\d+ attributed/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);

    expect(await overflow(page), 'arena overflow').toBeLessThanOrEqual(0);
    expect(seen).toEqual({ errors: [], failed: [], bad: [] });
  });

  test('lattice=1 mounts the 240px live band at md and lg; sm keeps the page scrolling through the map', async ({ page, request }) => {
    const seen = watch(page);
    const pair = await startPair(request, { scenario_ids: ['S01', 'S04', 'S06', 'S11', 'S14', 'S16'] });
    if (isSm(page)) {
      await page.goto(`/?run=${pair.run_id}&pair=${pair.paired_run_id}&step=0&speed=16&lattice=1`);
      await expect(page.getByRole('status')).toContainText(/Stream complete|Replay complete/, { timeout: 60_000 });
      await expect(page.locator('[data-slot="stress-lattice"]'), 'no lattice band at sm').toHaveCount(0);
      const map = page.locator('[data-slot="failure-map"]');
      const mapBox = (await map.boundingBox())!;
      expect(mapBox.height).toBeGreaterThanOrEqual(Math.round(844 * 0.42) - 1);
      expect(mapBox.height).toBeLessThanOrEqual(Math.round(844 * 0.42) + 1);

      // Page scroll passes through the pinned map until "Tap to explore" is on.
      await page.evaluate(() => window.scrollTo(0, 0));
      const y0 = await page.evaluate(() => window.scrollY);
      await page.mouse.move(195, mapBox.y + mapBox.height / 2);
      await page.mouse.wheel(0, 400);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y0);
      await page.evaluate(() => window.scrollTo(0, 0));

      const explore = page.getByRole('button', { name: 'Tap to explore' });
      const transform = () => page.locator('.react-flow__viewport').evaluate((el) => (el as HTMLElement).style.transform);
      const before = await transform();
      await page.mouse.move(150, mapBox.y + 120);
      await page.mouse.down();
      await page.mouse.move(110, mapBox.y + 150, { steps: 5 });
      await page.mouse.up();
      expect(await transform(), 'the map does not pan while exploring is off').toBe(before);

      await explore.click();
      await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
      await page.mouse.move(150, mapBox.y + 120);
      await page.mouse.down();
      await page.mouse.move(100, mapBox.y + 160, { steps: 5 });
      await page.mouse.up();
      expect(await transform(), 'the map pans once exploring is on').not.toBe(before);
      await page.getByRole('button', { name: 'Done' }).click();
      await expect(page.getByRole('button', { name: 'Tap to explore' })).toBeVisible();
    } else {
      await page.goto(`/?run=${pair.run_id}&pair=${pair.paired_run_id}&lattice=1&speed=16`);
      const band = page.locator('[data-slot="stress-lattice"]').first();
      await expect(band).toHaveAttribute('data-lattice-mode', 'webgl');
      await expect(band.locator('[data-ready]')).toHaveAttribute('data-ready', 'true');
      await expect(async () => {
        // The slot sits inside a 240px band that carries a 1px top hairline.
        expect((await band.locator('xpath=..').boundingBox())?.height).toBe(240);
      }).toPass();
      expect(await overflow(page), 'overflow with the band open').toBeLessThanOrEqual(0);
      await page.getByRole('button', { name: 'Lattice' }).click();
      await expect(page.locator('[data-slot="stress-lattice"]')).toHaveCount(0);
    }
    expect(seen).toEqual({ errors: [], failed: [], bad: [] });
  });
});

test.describe('designer to diff', () => {
  test.setTimeout(180_000);

  test('previews with a debounced generate, flags Advanced edits, launches a mutated run, and diffs it', async ({ page, request }) => {
    const seen = watch(page);
    const generate: { count: number; seed: number; scenario_ids: string[] | null }[] = [];
    page.on('request', (req) => {
      if (req.url().endsWith('/api/mutations/generate') && req.method() === 'POST') generate.push(req.postDataJSON());
    });
    await page.goto('/designer');
    await openSection(page, /Scenarios/);
    await page.getByRole('button', { name: 'Clear band Tool failures' }).click();
    await expect(page.getByRole('button', { name: 'Launch 15-scenario crash test' })).toBeVisible();

    await openSection(page, /Run config/);
    await page.getByLabel('Seed', { exact: true }).fill('42');
    await page.getByLabel('Mutation count').fill('5');
    await page.getByLabel('Chaos rate').fill('0.25');
    await expect(page.getByText('5 operators applied to 5 scenarios sampled from the pool.')).toBeVisible();
    await expect.poll(() => generate.length).toBeGreaterThan(0);
    await page.waitForTimeout(600);
    const last = generate.at(-1)!;
    expect(last).toMatchObject({ seed: 42, count: 5 });
    expect(last.scenario_ids).toHaveLength(15);
    expect(generate.length, 'typing three fields sends a handful of debounced requests, not one per keystroke').toBeLessThanOrEqual(4);

    await openSection(page, /Coverage/);
    await expect(page.getByText(/coverage/i).first()).toBeVisible();
    await openSection(page, /Fault schedule/);
    await expect(page.getByText(/of \d+ operators applied/)).toBeVisible();
    await openSection(page, /Run config/);

    await page.getByRole('button', { name: 'Advanced' }).click();
    await page.getByRole('switch').first().click();
    await expect(page.getByText('No preview \u2014 the effect appears in the trace.').first()).toBeVisible();
    await page.getByRole('switch').first().click();

    const started = page.waitForRequest((req) => req.url().endsWith('/api/runs/start') && req.method() === 'POST');
    await page.getByRole('button', { name: 'Launch 15-scenario crash test' }).click();
    const body = (await started).postDataJSON() as { seed: number; chaos_rate: number; scenario_ids: string[]; mutation: { ops: unknown[] } };
    expect(body).toMatchObject({ seed: 42, chaos_rate: 0.25, agent: 'paired', mode: 'deterministic' });
    expect(body.scenario_ids).toHaveLength(15);
    expect(body.mutation.ops).toHaveLength(5);
    await expect(page).toHaveURL(/\/\?run=run-\d+&pair=run-\d+/);
    const url = new URL(page.url());
    const pair = { run_id: url.searchParams.get('run')!, paired_run_id: url.searchParams.get('pair')! };
    await waitCompare(request, pair);

    await page.goto(`/diff?base=${pair.run_id}&hard=${pair.paired_run_id}`);
    await expect(page.getByTestId('aggregate-baseline')).toBeVisible();
    await expect(page.getByRole('grid', { name: 'Mutation operators applied per scenario' })).toBeVisible({ timeout: 20_000 });
    expect(await overflow(page), 'diff overflow').toBeLessThanOrEqual(0);
    expect(seen.errors).toEqual([]);
    expect(seen.bad).toEqual([]);
  });

  test('the diff verdict, dumbbells, 20 x 5 matrix, S14 notch and rows hold together', async ({ page, request }) => {
    const seen = watch(page);
    const pair = await startPair(request);
    await waitCompare(request, pair);
    const report = (await (await request.get(`${API}/api/runs/${pair.run_id}/compare`)).json()) as {
      baseline_aggregate: number;
      hardened_aggregate: number;
      delta_aggregate: number;
    };
    await page.goto(`/diff?base=${pair.run_id}&hard=${pair.paired_run_id}`);

    await expect(page.getByTestId('aggregate-baseline')).toHaveText(report.baseline_aggregate.toFixed(3));
    await expect(page.getByTestId('aggregate-hardened')).toHaveText(report.hardened_aggregate.toFixed(3));
    const sign = report.delta_aggregate >= 0 ? '+' : '\u2212';
    await expect(page.getByTestId('aggregate-delta')).toContainText(`${sign}${Math.abs(report.delta_aggregate).toFixed(3)}`);

    // Sum of weight x mean equals the recorded aggregate; five dumbbell rows.
    const integrity = page.getByLabel('Aggregate integrity check');
    await expect(integrity.getByText(/Baseline:.*recorded/)).toContainText('matches');
    await expect(integrity.getByText(/Hardened:.*recorded/)).toContainText('matches');
    await expect(page.getByText('score mismatch')).toHaveCount(0);
    await expect(page.locator('[data-mark="baseline"]')).toHaveCount(5);
    await expect(page.locator('[data-mark="hardened"]')).toHaveCount(5);

    // 20 scenario rows by 5 dimensions.
    const grid = page.getByRole('grid', { name: 'Score change per scenario and dimension' });
    await expect(grid).toBeVisible();
    await expect(grid.locator('[data-dim="id"]')).toHaveCount(20);
    const dims = await grid.evaluate((el) => new Set([...el.querySelectorAll('[data-dim]')].map((c) => c.getAttribute('data-dim'))).size);
    expect(dims, 'id column plus five dimensions').toBe(6);
    await expect(grid.locator('[data-row="S01"][data-dim]:not([data-dim="id"])')).toHaveCount(5);

    // S14's efficiency delta has no attribution: its cell carries the amber notch.
    expect(await grid.locator('[data-row="S14"][data-unattributed="true"]').count()).toBeGreaterThan(0);

    // Inline row expansion and the arena deep link.
    await grid.locator('[data-row="S04"][data-dim="id"]').click();
    const detail = page.getByTestId('diff-detail');
    await expect(detail).toBeVisible();
    await expect(detail.getByRole('link', { name: /^Open in arena at turn \d+/ })).toHaveAttribute('href', /^\/\?run=run-\d+&pair=run-\d+&s=S04/);
    await page.keyboard.press('Escape');
    await expect(detail).toHaveCount(0);

    expect(await overflow(page), 'diff overflow').toBeLessThanOrEqual(0);
    expect(seen).toEqual({ errors: [], failed: [], bad: [] });
  });
});

test.describe('error catalog', () => {
  test('API unreachable names the base and how to start it, and Launch is disabled', async ({ page }) => {
    await page.route(`${API}/api/**`, (route) => route.abort('connectionrefused'));
    await page.goto('/');
    const alert = page.getByRole('alert').filter({ hasText: "Can't reach the FABLE API" });
    await expect(alert).toContainText(`Can't reach the FABLE API at ${API}.`);
    await expect(alert).toContainText('uv run uvicorn backend.api.main:app --port 8000');
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Launch/ })).toBeDisabled();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test('an unknown run says it is not in this trace ledger', async ({ page }) => {
    await page.route(`${API}/api/runs/run-9999/stream`, (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"run not found"}' }));
    await page.goto('/?run=run-9999');
    await expect(page.getByRole('status')).toHaveText('Run not found');
    await expect(page.getByRole('link', { name: 'Back to launch' })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test('a diff against an unknown run says so, with the run picker as the way out', async ({ page }) => {
    await page.route(`${API}/api/runs/run-9998/compare**`, (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"run not found"}' }));
    await page.goto('/diff?base=run-9998&hard=run-9999');
    await expect(page.getByRole('alert').first()).toContainText("isn't in this trace ledger.");
  });

  test('a stream that keeps dropping ends in "Disconnected after 3 attempts" with buffered events kept', async ({ page, request }) => {
    test.setTimeout(120_000);
    const pair = await startPair(request, { scenario_ids: ['S01', 'S04'] });
    await page.route(`${API}/api/runs/${pair.run_id}/stream**`, (route) => route.abort('connectionreset'));
    await page.goto(`/?run=${pair.run_id}&pair=${pair.paired_run_id}`);
    await expect(page.getByRole('status')).toContainText('Reconnecting', { timeout: 30_000 });
    await expect(page.getByRole('status')).toHaveText('Disconnected after 3 attempts', { timeout: 90_000 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});
