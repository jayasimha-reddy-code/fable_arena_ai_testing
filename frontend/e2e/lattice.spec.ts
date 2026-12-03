import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { VIEW, addVec, buildLatticeGrid, projectAtRest } from '../components/lattice/latticeModel';
import type { ScenariosResponse } from '../lib/api-types';

/*
 * The stress lattice in a real browser against the real backend: two draw calls, a demand
 * frameloop that renders nothing while idle, pointer craft on the idle header, the poster
 * fallbacks, GPU disposal on unmount, clean hydration, and the live band above the arena.
 */

const API = 'http://localhost:8001';
const IDS = ['S01', 'S04', 'S06', 'S11', 'S14', 'S16'];

const isSm = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

/** Console errors and uncaught exceptions, which is where a hydration mismatch shows up. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function frames(host: Locator): Promise<number> {
  return Number((await host.getAttribute('data-frames')) ?? '0');
}

/** Waits until the frame counter stops moving, then proves it stays still for `quietMs`. */
async function expectIdle(host: Locator, quietMs = 700) {
  await expect
    .poll(
      async () => {
        const before = await frames(host);
        await host.page().waitForTimeout(250);
        return (await frames(host)) - before;
      },
      { timeout: 5000 },
    )
    .toBe(0);
  const settled = await frames(host);
  await host.page().waitForTimeout(quietMs);
  expect(await frames(host)).toBe(settled);
}

async function scenarioPoint(request: APIRequestContext, page: Page, id: string) {
  const suite = (await (await request.get(`${API}/api/scenarios`)).json()) as ScenariosResponse;
  const grid = buildLatticeGrid(suite.scenarios);
  const slot = grid.slots[grid.indexOf.get(id)!]!;
  const [x, y] = projectAtRest(addVec(slot.base, [0, 0, 0]));
  const box = (await page.locator('[data-lattice-box]').first().boundingBox())!;
  return {
    x: box.x + ((x - VIEW.left) / VIEW.width) * box.width,
    y: box.y + ((VIEW.top - y) / VIEW.height) * box.height,
    band: slot.band,
  };
}

async function readyLattice(page: Page) {
  const slot = page.locator('[data-slot="stress-lattice"]').first();
  await expect(slot).toHaveAttribute('data-lattice-mode', 'webgl');
  const host = slot.locator('[data-ready]');
  await expect(host).toHaveAttribute('data-ready', 'true');
  return { slot, host };
}

test.describe('stress lattice on the idle command header', () => {
  test('draws in exactly two calls, hydrates cleanly, and renders no frames while idle', async ({ page }) => {
    test.skip(isSm(page), 'sm uses the poster on coarse pointers');
    const errors = watchErrors(page);
    await page.goto('/');
    const { slot, host } = await readyLattice(page);
    await expect(host).toHaveAttribute('data-draw-calls', '2');
    await expect(slot.locator('canvas')).toHaveAttribute('aria-hidden', 'true');
    await expect(slot.locator('canvas')).toHaveCount(1);
    await expectIdle(host);
    await expect(host).toHaveAttribute('data-draw-calls', '2');
    expect(errors).toEqual([]);
  });

  test('hover shows the chip with an impulse, click pins it, Esc unpins it, and nothing navigates', async ({ page, request }) => {
    test.skip(isSm(page), 'pointer craft is md and lg only');
    await page.goto('/');
    const { host } = await readyLattice(page);
    await expect(page.getByText(/scenarios · ledger/)).toBeVisible();
    await expectIdle(host);
    const url = page.url();

    const s08 = await scenarioPoint(request, page, 'S08');
    const chip = page.locator('[data-lattice-chip]');
    const before = await frames(host);
    await page.mouse.move(s08.x, s08.y, { steps: 4 });
    await expect(chip).toHaveAttribute('data-visible', 'true');
    await expect(chip).toHaveText(`S08 · ${s08.band}`);
    expect(await frames(host)).toBeGreaterThan(before);
    await expectIdle(host, 500);

    await page.mouse.click(s08.x, s08.y);
    const heading = page.getByRole('heading', { level: 1 });
    const away = (await heading.boundingBox())!;
    await page.mouse.move(away.x + 10, away.y + 10, { steps: 4 });
    await expect(chip).toHaveAttribute('data-visible', 'true');
    await page.keyboard.press('Escape');
    await expect(chip).toHaveAttribute('data-visible', 'false');
    expect(page.url()).toBe(url);
    await expectIdle(host, 500);

    // An edge-column chip stays inside the lattice box instead of running into the labels.
    const s10 = await scenarioPoint(request, page, 'S10');
    await page.mouse.move(s10.x, s10.y, { steps: 4 });
    await expect(chip).toHaveText(`S10 · ${s10.band}`);
    await expect(chip).toHaveAttribute('data-visible', 'true');
    const chipBox = (await chip.boundingBox())!;
    const latticeBox = (await page.locator('[data-lattice-box]').boundingBox())!;
    expect(chipBox.x + chipBox.width).toBeLessThanOrEqual(latticeBox.x + latticeBox.width + 0.5);
    expect(chipBox.x).toBeGreaterThanOrEqual(latticeBox.x - 0.5);
  });

  test('tilts toward the pointer over the header and stops rendering once back at rest', async ({ page }) => {
    test.skip(isSm(page), 'pointer craft is md and lg only');
    await page.goto('/');
    const { host } = await readyLattice(page);
    await expectIdle(host);
    const header = (await page.getByRole('region', { name: 'Command header' }).boundingBox())!;
    const before = await frames(host);
    await page.mouse.move(header.x + 20, header.y + header.height / 2, { steps: 2 });
    await page.mouse.move(header.x + header.width - 20, header.y + 40, { steps: 12 });
    expect(await frames(host)).toBeGreaterThan(before);
    await page.mouse.move(header.x + header.width / 2, header.y + header.height + 60, { steps: 3 });
    await expectIdle(host);
  });

  test('releases every GPU resource on unmount and swaps to the poster when the tab is hidden', async ({ page }) => {
    test.skip(isSm(page), 'sm uses the poster on coarse pointers');
    await page.goto('/');
    const { slot } = await readyLattice(page);

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(slot).toHaveAttribute('data-lattice-mode', 'poster');
    await expect(slot).toHaveAttribute('data-poster-reason', 'hidden');
    await expect(slot.locator('canvas')).toHaveCount(0);
    await expect(slot.locator('svg line')).toHaveCount(31);
    const disposed = await page.evaluate(() =>
      performance.getEntriesByName('fable-lattice:disposed').map((e) => (e as PerformanceMark).detail),
    );
    expect(disposed.length).toBeGreaterThan(0);
    expect(disposed.at(-1)).toEqual({ geometries: 0, textures: 0, programs: 0 });

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await readyLattice(page);

    await page.getByRole('link', { name: 'Design a run' }).click();
    await expect(page).toHaveURL(/\/designer/);
    await expect
      .poll(() => page.evaluate(() => performance.getEntriesByName('fable-lattice:disposed').length))
      .toBe(disposed.length + 1);
    const last = await page.evaluate(() =>
      (performance.getEntriesByName('fable-lattice:disposed').at(-1) as PerformanceMark).detail,
    );
    expect(last).toEqual({ geometries: 0, textures: 0, programs: 0 });
  });
});

test.describe('stress lattice fallbacks', () => {
  test('shows the poster with the same 4 x 5 lattice under reduced motion', async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const slot = page.locator('[data-slot="stress-lattice"]');
    await expect(slot).toHaveAttribute('data-lattice-mode', 'poster');
    await expect(slot).toHaveAttribute('data-poster-reason', 'reduced-motion');
    await expect(slot.locator('canvas')).toHaveCount(0);
    await expect(slot.locator('svg line')).toHaveCount(31);
    await expect(slot.locator('svg g[transform]')).toHaveCount(20);
    expect(errors).toEqual([]);
  });

  test('uses the poster on coarse pointers at sm', async ({ page }) => {
    test.skip(!isSm(page), 'sm only');
    await page.goto('/');
    const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    const slot = page.locator('[data-slot="stress-lattice"]');
    await expect(slot).toHaveAttribute('data-lattice-mode', coarse ? 'poster' : 'webgl');
    if (coarse) await expect(slot).toHaveAttribute('data-poster-reason', 'coarse-sm');
    const box = (await slot.boundingBox())!;
    expect(box.height).toBeCloseTo(220, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe('live lattice band', () => {
  test('mirrors the strip, draws in two calls, and idles once the replay ends', async ({ page, request }) => {
    test.skip(isSm(page), 'the band is md and lg only');
    const errors = watchErrors(page);
    const res = await request.post(`${API}/api/runs/start`, { data: { scenario_ids: IDS } });
    expect(res.ok()).toBe(true);
    const start = (await res.json()) as { runs: { run_id: string; variant: string }[] };
    const base = start.runs.find((r) => r.variant === 'baseline')!.run_id;
    const hard = start.runs.find((r) => r.variant === 'hardened')!.run_id;

    await page.goto(`/?run=${base}&pair=${hard}&lattice=1&speed=16`);
    const strip = page.getByRole('img', { name: /Strain per scenario at the playhead/ });
    await expect(strip).toBeVisible();
    await expect(strip.locator('rect')).not.toHaveCount(0);
    const { host } = await readyLattice(page);
    await expect(host).toHaveAttribute('data-draw-calls', '2');
    await expect(page.getByRole('status').filter({ hasText: 'Replay complete' })).toBeVisible({ timeout: 60_000 });
    await expect(strip).toHaveAttribute('aria-label', /[1-9]\d* succeeded|[1-9]\d* failed/);
    await expectIdle(host);

    await page.getByRole('button', { name: 'Lattice' }).click();
    await expect(page.locator('[data-slot="stress-lattice"]')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() =>
          (performance.getEntriesByName('fable-lattice:disposed').at(-1) as PerformanceMark | undefined)?.detail,
        ),
      )
      .toEqual({ geometries: 0, textures: 0, programs: 0 });
    expect(errors).toEqual([]);
  });
});
