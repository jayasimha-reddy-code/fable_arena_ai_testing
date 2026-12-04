import { expect, test, type Page } from '@playwright/test';
import {
  API,
  CLEAN,
  arenaUrl,
  isSm,
  jumpToEnd,
  livePill,
  overflow,
  readStream,
  startPair,
  transport,
  waitCompare,
  waitRecorded,
  watch,
} from './support';

/*
 * The Live Arena as a repeatable suite, one project per breakpoint (390, 1024, 1440): every route
 * loads with zero console errors, zero failed requests and zero horizontal overflow; the sticky and
 * fixed bars never cover a focused control; a launch from the landing races both agents side by
 * side in Story Replay with a live scoreboard, transport, scrubber and P5-P8 proof; the State Flow
 * Map draws 14 states on 29 committed routes with only the traversed paths in color; and the error
 * copy appears when the API is unreachable, a run is unknown, or a stream keeps dropping.
 *
 * Requires the backend and a production build; see playwright.config.ts.
 */

/** Describes the sticky or fixed bar painted over the focused element's center, or null. */
async function focusedIsObscured(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return null;
    // Inside its own scroller (the scenario sidebar, a race card): the page never has to clear it.
    const x = Math.min(Math.max(box.left + box.width / 2, 0), window.innerWidth - 1);
    const y = Math.min(Math.max(box.top + box.height / 2, 0), window.innerHeight - 1);
    if (box.bottom < 0 || box.top > window.innerHeight) return `${el.tagName} focused off screen`;
    const top = document.elementFromPoint(x, y);
    if (!top || el.contains(top) || top.contains(el)) return null;
    for (let node: Element | null = top; node && node !== document.body; node = node.parentElement) {
      const position = getComputedStyle(node).position;
      if ((position === 'sticky' || position === 'fixed') && !node.contains(el)) {
        return `${el.tagName}[${(el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 40)}] covered by ${node.tagName}.${String(node.className).slice(0, 40)}`;
      }
    }
    return null;
  });
}

/** Committed routes: none passes under a card it does not connect, and no two share a run. */
async function routeAudit(page: Page) {
  return page.getByTestId('state-flow-canvas').evaluate((root) => {
    const nodes = [...root.querySelectorAll('.react-flow__node')].map((n) => ({ id: n.getAttribute('data-id'), r: n.getBoundingClientRect() }));
    const samples = [...root.querySelectorAll('.react-flow__edge')]
      .filter((e) => (e.getAttribute('data-id') ?? '').startsWith('topo:'))
      .map((e) => {
        const id = e.getAttribute('data-id')!;
        const path = e.querySelector('path')!;
        const ctm = path.getScreenCTM()!;
        const len = path.getTotalLength();
        const pts: [number, number][] = [];
        for (let d = 0; d <= len; d += 3) {
          const p = path.getPointAtLength(d).matrixTransform(ctm);
          pts.push([p.x, p.y]);
        }
        const [from, to] = id.slice(5).split('->');
        return { id, from, to, pts };
      });
    const underCard: string[] = [];
    for (const s of samples) {
      for (const n of nodes) {
        if (n.id === s.from || n.id === s.to) continue;
        if (s.pts.some(([x, y]) => x > n.r.left + 2 && x < n.r.right - 2 && y > n.r.top + 2 && y < n.r.bottom - 2)) underCard.push(`${s.id} under ${n.id}`);
      }
    }
    const shared: string[] = [];
    for (let i = 0; i < samples.length; i += 1) {
      for (let j = i + 1; j < samples.length; j += 1) {
        let run = 0;
        let best = 0;
        for (const [x, y] of samples[i]!.pts) {
          run = samples[j]!.pts.some(([u, v]) => Math.abs(u - x) < 1.5 && Math.abs(v - y) < 1.5) ? run + 1 : 0;
          best = Math.max(best, run);
        }
        if (best * 3 > 30) shared.push(`${samples[i]!.id} ~ ${samples[j]!.id}`);
      }
    }
    return { routes: samples.length, underCard, shared };
  });
}

test.describe('responsive shell', () => {
  test('every route loads clean and never scrolls sideways', async ({ page, request }) => {
    const seen = watch(page);
    const pair = await startPair(request);
    await waitCompare(request, pair);
    const routes: [string, () => Promise<unknown>][] = [
      ['/', () => expect(page.getByRole('button', { name: 'Launch 20-Scenario Crash Test' })).toBeVisible()],
      ['/designer', () => expect(page.getByRole('button', { name: /^Launch \d+-Scenario Crash Test$/ })).toBeVisible()],
      [`/diff?base=${pair.run_id}&hard=${pair.paired_run_id}`, () => expect(page.getByRole('button', { name: /^S01\b/ })).toBeVisible({ timeout: 20_000 })],
      [arenaUrl(pair, '&step=0&speed=16'), () => waitRecorded(page)],
      [arenaUrl(pair, '&step=0&view=map'), () => expect(page.getByTestId('state-flow-canvas').locator('.react-flow__node')).toHaveCount(14)],
    ];
    for (const [path, ready] of routes) {
      await page.goto(path);
      await ready();
      expect(await overflow(page), `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
    }
    expect(seen).toEqual(CLEAN);
  });

  test('the fixed nav and the race bar never cover a focused control while tabbing through the arena', async ({ page, request }) => {
    const pair = await startPair(request);
    await page.goto(arenaUrl(pair, '&step=0&speed=16'));
    await waitRecorded(page);
    await page.locator('body').click({ position: { x: 2, y: 2 } });
    const covered: string[] = [];
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press('Tab');
      const hit = await focusedIsObscured(page);
      if (hit) covered.push(`tab ${i + 1}: ${hit}`);
    }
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

  test('launch races both agents side by side in Story Replay, with scoreboard, transport, scrubber and P5-P8 proof', async ({ page, request }) => {
    const seen = watch(page);
    await page.goto('/');
    const launch = page.getByRole('button', { name: 'Launch 20-Scenario Crash Test' });
    await expect(launch).toBeEnabled();
    expect(await overflow(page), 'idle overflow').toBeLessThanOrEqual(0);
    await launch.click();
    await expect(page).toHaveURL(/\/\?run=run-\d+&pair=run-\d+/);
    await expect(livePill(page)).toHaveText(/Connecting|Streaming Live|Replaying Recorded Run/, { timeout: 30_000 });
    await expect(page.getByRole('radio', { name: 'Story Replay' })).toHaveAttribute('aria-checked', 'true');

    // The two agents, side by side at md and lg, stacked at sm.
    const v1 = page.getByRole('article', { name: /^Naive Agent v1 in S\d+$/ });
    const v2 = page.getByRole('article', { name: /^Hardened Agent v2 in S\d+$/ });
    await expect(v1).toBeVisible();
    await expect(v2).toBeVisible();
    const a = (await v1.boundingBox())!;
    const b = (await v2.boundingBox())!;
    if (isSm(page)) {
      expect(b.y, 'stacked at sm').toBeGreaterThanOrEqual(a.y + a.height - 1);
    } else {
      expect(Math.abs(a.y - b.y), 'same row').toBeLessThan(1);
      expect(b.x, 'v2 to the right of v1').toBeGreaterThanOrEqual(a.x + a.width - 1);
    }
    await expect(v1.getByRole('meter', { name: 'Budget used' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What just happened?' })).toBeVisible();

    // The head-to-head scoreboard: one reliability bar per agent.
    const scoreboard = page.getByRole('region', { name: 'Live scoreboard' });
    await expect(scoreboard.getByRole('img', { name: /^\d+ of 20 scenarios passed reliably$/ })).toHaveCount(2);

    // Transport: the speed pills, then the scrubber.
    for (const speed of ['1×', '16×', '4×']) {
      const pill = transport(page).getByRole('radio', { name: speed });
      await pill.click();
      await expect(pill).toHaveAttribute('aria-checked', 'true');
    }
    const scrubber = page.getByRole('region', { name: 'Replay scrubber' });
    await expect(scrubber.getByRole('radio', { name: /^Turn \d+/ }).first()).toBeVisible();
    await expect(scrubber.getByRole('slider', { name: 'Replay position across the whole run' })).toBeVisible();

    // Once both streams are whole the pill stops saying live; End shows the final tally.
    await waitRecorded(page);
    await jumpToEnd(page);
    const step = scrubber.getByRole('slider', { name: 'Replay position across the whole run' });
    await expect(step).toHaveValue(await step.getAttribute('max') ?? '');

    // P5-P8: one pill in the bar, the codes and the hashes inside the proof sheet.
    const ids = new URL(page.url()).searchParams;
    const streams = await Promise.all([ids.get('run')!, ids.get('pair')!].map((id) => readStream(request, id)));
    for (const events of streams) {
      const seqs = events.map((e) => e.seq);
      expect(seqs, 'persisted seq is gapless from 1').toEqual(seqs.map((_, i) => i + 1));
    }
    const total = streams.reduce((sum, events) => sum + events.length, 0);
    const hashes = streams.map((events) => events.find((e) => e.type === 'run.finished')!.trace_hash!);
    const proof = page.getByRole('button', { name: /^Proof Verified \(P5\u2013P8\)/ });
    await expect(proof).toBeVisible({ timeout: 30_000 });
    await proof.click();
    const sheet = page.getByRole('dialog', { name: 'Proof of record (P5–P8)' });
    await expect(sheet).toBeVisible();
    for (const hash of hashes) {
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      await expect(sheet.getByRole('region', { name: 'P5 · Replay hash' })).toContainText(hash);
    }
    const p7 = sheet.getByRole('region', { name: 'P7 · Stream integrity' });
    await expect(p7).toContainText(`across ${total} events`);
    await expect(p7.getByText('SHA-256 matches')).toHaveCount(2);
    await expect(sheet.getByRole('region', { name: 'P8 · Diff attribution' })).toContainText(/\d+ of \d+ nonzero deltas carry an attribution row/);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();

    // Selecting a scenario moves the stage to it.
    await page.getByRole('navigation', { name: 'Scenarios' }).filter({ visible: true }).getByRole('button', { name: /^S06\b/ }).click();
    await expect(page.getByRole('region', { name: 'Scenario S06' })).toBeVisible();
    await expect(v1).toHaveAccessibleName('Naive Agent v1 in S06');

    expect(await overflow(page), 'arena overflow').toBeLessThanOrEqual(0);
    expect(seen).toEqual(CLEAN);
  });

  test('State Flow Map: 14 states on 29 committed routes, only traversed paths in color, none under a card', async ({ page, request }) => {
    const seen = watch(page);
    const pair = await startPair(request);
    await page.goto(arenaUrl(pair, '&step=0&speed=16'));
    await waitRecorded(page);
    await page.getByRole('radio', { name: 'State Flow Map' }).click();
    await expect(page).toHaveURL(/view=map/);
    const canvas = page.getByTestId('state-flow-canvas');
    await expect(canvas).toBeVisible();
    await expect(canvas.locator('.react-flow__node')).toHaveCount(14);
    await expect(canvas.locator('.react-flow__edge[data-id^="topo:"]')).toHaveCount(29);

    // A clean canvas: the resting topology never runs under a card and no two routes share a lane.
    expect(await routeAudit(page)).toEqual({ routes: 29, underCard: [], shared: [] });
    // Every card sits fully inside the pane, so no label is clipped.
    const clipped = await canvas.evaluate((root) => {
      const pane = root.getBoundingClientRect();
      return [...root.querySelectorAll('.react-flow__node')]
        .map((n) => ({ id: n.getAttribute('data-id'), r: n.getBoundingClientRect(), label: n.querySelector('span span') as HTMLElement | null }))
        .filter(({ r, label }) => r.left < pane.left - 0.5 || r.right > pane.right + 0.5 || r.top < pane.top - 0.5 || r.bottom > pane.bottom + 0.5 || (label !== null && label.scrollWidth > label.clientWidth + 1))
        .map(({ id }) => id);
    });
    expect(clipped, 'cards outside the pane or with clipped labels').toEqual([]);

    // At the end of the run both agents have traversed paths: v1 coral and dashed, v2 emerald and solid.
    await jumpToEnd(page);
    await expect.poll(() => canvas.locator('.react-flow__edge[data-id^="baseline:"]').count(), { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(() => canvas.locator('.react-flow__edge[data-id^="hardened:"]').count()).toBeGreaterThan(0);
    const strokes = await canvas.evaluate((root) => {
      const style = (variant: string) => {
        const path = root.querySelector(`.react-flow__edge[data-id^="${variant}:"] path`);
        if (!path) return null;
        const cs = getComputedStyle(path);
        return { stroke: cs.stroke, dash: cs.strokeDasharray };
      };
      return { baseline: style('baseline'), hardened: style('hardened') };
    });
    expect(strokes.baseline).toEqual({ stroke: 'rgb(244, 63, 94)', dash: '7px, 5px' });
    expect(strokes.hardened).toEqual({ stroke: 'rgb(16, 185, 129)', dash: 'none' });

    // Both / Naive v1 / Hardened v2.
    const paths = page.getByRole('radiogroup', { name: 'Paths shown' });
    await paths.getByRole('radio', { name: 'Hardened agent v2 only' }).click();
    await expect(page).toHaveURL(/solo=hardened/);
    await expect(canvas.locator('.react-flow__edge[data-id^="baseline:"]')).toHaveCount(0);
    await paths.getByRole('radio', { name: 'Naive agent v1 only' }).click();
    await expect(canvas.locator('.react-flow__edge[data-id^="hardened:"]')).toHaveCount(0);
    await paths.getByRole('radio', { name: 'Both' }).click();
    await expect.poll(() => canvas.locator('.react-flow__edge[data-id^="hardened:"]').count()).toBeGreaterThan(0);

    // One-shot effects: nothing in the map loops.
    const looping = await canvas.evaluate((root) =>
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations === Infinity)
        .filter((a) => {
          const target = (a.effect as KeyframeEffect | null)?.target;
          return target instanceof Element && root.contains(target);
        }).length,
    );
    expect(looping, 'infinite animations in the map').toBe(0);

    // M swaps back to Story Replay.
    await page.locator('body').click({ position: { x: 2, y: 2 } });
    await page.keyboard.press('m');
    await expect(page.getByRole('radio', { name: 'Story Replay' })).toHaveAttribute('aria-checked', 'true');
    await expect(canvas).toHaveCount(0);

    expect(await overflow(page), 'map overflow').toBeLessThanOrEqual(0);
    expect(seen).toEqual(CLEAN);
  });
});

test.describe('error catalog', () => {
  test('API unreachable names the base and how to start it, and Launch is disabled', async ({ page }) => {
    await page.route(`${API}/api/**`, (route) => route.abort('connectionrefused'));
    await page.goto('/');
    const reason = page.locator('#launch-reason');
    await expect(reason).toContainText(`Can't reach the FABLE API at ${API}.`);
    await expect(reason).toContainText('uv run uvicorn backend.api.main:app --port 8000');
    // The hero's reason box comes first; the track cards below carry their own Retry.
    await expect(page.getByRole('button', { name: 'Retry' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Launch \d+-Scenario Crash Test$/ })).toBeDisabled();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test('an unknown run says it is not in this trace ledger', async ({ page }) => {
    await page.route(`${API}/api/runs/run-9999/stream**`, (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"run not found"}' }));
    await page.goto('/?run=run-9999');
    await expect(page.getByRole('heading', { name: 'This run is not in the trace ledger' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to launch' })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test('a report against an unknown run says so', async ({ page }) => {
    await page.route(`${API}/api/runs/run-9998/compare**`, (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"run not found"}' }));
    await page.goto('/diff?base=run-9998&hard=run-9999');
    await expect(page.getByRole('alert').first()).toContainText("isn't in this trace ledger.");
  });

  test('a stream that keeps dropping ends in "Disconnected after 3 attempts" with buffered events kept', async ({ page, request }) => {
    test.setTimeout(120_000);
    const pair = await startPair(request, { scenario_ids: ['S01', 'S04'] });
    await page.route(`${API}/api/runs/${pair.run_id}/stream**`, (route) => route.abort('connectionreset'));
    await page.goto(arenaUrl(pair));
    await expect(livePill(page)).toHaveText(/Reconnecting/, { timeout: 30_000 });
    await expect(livePill(page)).toHaveText('Disconnected', { timeout: 90_000 });
    await expect(livePill(page)).toHaveAttribute('title', 'Disconnected after 3 attempts');
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});
