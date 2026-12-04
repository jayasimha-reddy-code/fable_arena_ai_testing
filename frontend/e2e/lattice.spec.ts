import { expect, test, type Page } from '@playwright/test';
import { API, isSm, watch } from './support';
import type { ScenariosResponse } from '../lib/api-types';

/*
 * The landing's 3D arena sculpture (components/lattice/ArenaHero3D.tsx) in a real browser against
 * the real backend: it draws in WebGL and hydrates cleanly, a hovered sphere names its real
 * scenario and lights its track, the track pills answer back, and reduced motion gets the SVG twin
 * of the same 20 scenarios. Frame pacing, the off-screen pause and GPU disposal are in
 * failure-map.perf.spec.ts.
 */

const hero = (page: Page) => page.locator('[data-hero-mode]');

async function readyHero(page: Page) {
  await expect(hero(page)).toHaveAttribute('data-hero-mode', 'webgl');
  await expect(hero(page)).toHaveAttribute('data-hero-ready', 'true', { timeout: 20_000 });
}

/** Sweeps the canvas until the pointer is over a sphere (the canvas sets a pointer cursor). */
async function hoverAnySphere(page: Page) {
  const box = (await hero(page).locator('canvas').boundingBox())!;
  for (let y = box.y + box.height * 0.3; y < box.y + box.height * 0.8; y += 16) {
    for (let x = box.x + box.width * 0.08; x < box.x + box.width * 0.92; x += 16) {
      await page.mouse.move(x, y);
      if (await page.evaluate(() => document.body.style.cursor === 'pointer')) return;
    }
  }
  throw new Error('no sphere under the pointer anywhere on the canvas');
}

test.describe('3D arena sculpture', () => {
  test('draws in WebGL, hydrates without errors, and stays out of the accessibility tree', async ({ page }) => {
    const seen = watch(page);
    await page.goto('/');
    await readyHero(page);
    await expect(hero(page).locator('canvas')).toHaveCount(1);
    await expect(hero(page).locator('[aria-hidden="true"] canvas')).toHaveCount(1);
    const size = await hero(page).locator('canvas').evaluate((c: HTMLCanvasElement) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }));
    expect(size.cw, 'the canvas has a layout size').toBeGreaterThan(200);
    // R3F floors the drawing buffer to whole device pixels.
    expect(size.w, 'the drawing buffer follows the device pixel ratio').toBeGreaterThanOrEqual(size.cw - 1);
    expect(seen.errors).toEqual([]);
  });

  test('a hovered sphere names its real scenario and lights its track; the track pills answer back', async ({ page, request }) => {
    test.skip(isSm(page), 'hover is md and lg; touch taps the same handler');
    const suite = (await (await request.get(`${API}/api/scenarios`)).json()) as ScenariosResponse;
    const ids = new Set(suite.scenarios.map((s) => s.scenario_id));
    await page.goto('/');
    await readyHero(page);
    await hoverAnySphere(page);
    const tip = page.getByTestId('hero-tooltip');
    await expect(tip).toBeVisible();
    const id = (await tip.textContent())?.match(/S\d{2}/)?.[0] ?? '';
    expect(ids.has(id), `tooltip names a scenario from /api/scenarios (${id})`).toBe(true);
    const scenario = suite.scenarios.find((s) => s.scenario_id === id)!;
    await expect(tip).toContainText(scenario.title);
    // Its track pill is pressed while the sphere is hovered.
    const pills = page.getByRole('list', { name: 'Disaster tracks' });
    await expect(pills.locator('button[aria-pressed="true"]')).toHaveCount(1);

    // Away from the sculpture the tooltip and the focus go.
    await page.mouse.move(5, 5);
    await expect(tip).toHaveCount(0);
    await expect(pills.locator('button[aria-pressed="true"]')).toHaveCount(0);

    // The pills answer back.
    const pill = pills.getByRole('button', { name: /Budget Traps/ });
    await pill.hover();
    await expect(pill).toHaveAttribute('aria-pressed', 'true');
  });

  test('reduced motion shows the SVG twin of the same 20 scenarios', async ({ page, request }) => {
    const seen = watch(page);
    const suite = (await (await request.get(`${API}/api/scenarios`)).json()) as ScenariosResponse;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-hero-mode', 'fallback');
    const twin = page.getByRole('img', { name: 'Twenty scenarios in four color-coded tracks orbiting the agent under test' });
    await expect(twin.locator('title')).toHaveCount(suite.scenarios.length);
    await expect(hero(page).locator('canvas')).toHaveCount(0);
    expect(seen.errors).toEqual([]);
  });
});
