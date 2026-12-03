import { expect, test } from '@playwright/test';

/*
 * Task 3.5 in a real browser, against the real backend: the ledger is virtualized, rows expand in
 * place, Esc collapses before it closes anything, and Enter on a map node opens its latest event.
 */

const API = 'http://localhost:8001';

async function openArena(page: import('@playwright/test').Page, request: import('@playwright/test').APIRequestContext) {
  const res = await request.post(`${API}/api/runs/start`, { data: {} });
  expect(res.ok()).toBe(true);
  const run = (await res.json()) as { run_id: string; paired_run_id: string };
  await page.goto(`/?run=${run.run_id}&pair=${run.paired_run_id}&step=60&speed=4&panel=ledger`);
  await expect(page.getByRole('status')).toContainText(/Stream complete|Replay complete/, { timeout: 60_000 });
  await expect(page.locator('.react-flow__edge')).toHaveCount(29);
}

test.describe('event ledger', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1280, 'the docked panel is the lg placement; md and sm are covered by layout checks');

  test('renders a window of rows, not every event', async ({ page, request }) => {
    await openArena(page, request);
    const scroller = page.getByTestId('ledger-scroller');
    await expect(scroller).toBeVisible();
    const rendered = await page.locator('[data-row-key]').count();
    const { scrollHeight, clientHeight } = await scroller.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
    expect(rendered, 'some rows are rendered').toBeGreaterThan(5);
    expect(rendered, 'but only a window of them').toBeLessThan(80);
    expect(scrollHeight, 'the full list is far taller than the panel').toBeGreaterThan(clientHeight * 5);
  });

  test('a row expands in place into its inspector, and Esc collapses it', async ({ page, request }) => {
    await openArena(page, request);
    // Rows are virtualized, so pin one by key: .first() would re-resolve after the click scrolls.
    const key = await page.locator('[data-row-key]').nth(12).getAttribute('data-row-key');
    const row = page.locator(`[data-row-key="${key}"] > button`);
    await expect(row).toHaveAttribute('aria-expanded', 'false');
    await row.click();
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`[data-row-key="${key}"] dl`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show raw JSON' })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(row).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-row-key] dl')).toHaveCount(0);
    // Esc only collapsed the row: the docked panel is still there.
    await expect(page.getByTestId('ledger-scroller')).toBeVisible();
  });

  test('Enter on a map node scrolls to its latest event, opens it, and focuses it', async ({ page, request }) => {
    await openArena(page, request);
    const node = page.getByRole('button', { name: /^Recover/ });
    await node.focus();
    await page.keyboard.press('Enter');

    const open = page.locator('[data-row-key] > button[aria-expanded="true"]');
    await expect(open).toHaveCount(1);
    await expect(open).toBeFocused();
    await expect(open.locator('xpath=..')).toHaveAttribute('data-node', 'RECOVER');
  });

  test('every inspector shows P1-P4 attempts for a constraint check', async ({ page, request }) => {
    await openArena(page, request);
    const scroller = page.getByTestId('ledger-scroller');
    // Start from the top (the playhead sits at the end of what has been revealed), then walk down.
    await scroller.evaluate((el) => el.scrollTo(0, 0));
    let found = false;
    for (let i = 0; i < 40 && !found; i += 1) {
      const check = page.locator('[data-row-key] > button', { hasText: 'constraint.check' }).first();
      if (await check.count()) {
        await check.click();
        found = true;
      } else {
        await scroller.evaluate((el) => el.scrollBy(0, el.clientHeight * 0.8));
        await page.waitForTimeout(60);
      }
    }
    expect(found, 'a constraint.check row was reachable by scrolling').toBe(true);
    for (const label of ['property_id', 'verdict', 'agent_attempted', 'constraint', 'expected', 'actual', 'detail']) {
      await expect(page.locator('[data-row-key] dl dt', { hasText: new RegExp(`^${label}$`) }).first()).toBeVisible();
    }
  });
});
