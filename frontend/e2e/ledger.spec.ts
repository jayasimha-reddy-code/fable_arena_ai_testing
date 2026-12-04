import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { arenaUrl, startPair, waitRecorded } from './support';

/*
 * The Event Log in the Engineering Trace & Faults drawer, in a real browser against the real
 * backend: it is virtualized, rows expand in place with Raw JSON one click away, Esc collapses a
 * row before it closes the drawer, and clicking a state on the State Flow Map opens its latest event.
 */

async function openArena(page: Page, request: APIRequestContext, extra = '') {
  const pair = await startPair(request);
  await page.goto(arenaUrl(pair, `&step=60&speed=4${extra}`));
  await waitRecorded(page);
  return pair;
}

const drawer = (page: Page) => page.getByRole('dialog', { name: 'Engineering Trace & Faults' });

async function openLog(page: Page) {
  await page.getByRole('button', { name: 'Trace & Faults' }).click();
  await expect(drawer(page)).toBeVisible();
  await expect(drawer(page).getByRole('radio', { name: 'Event Log' })).toHaveAttribute('aria-checked', 'true');
  const scroller = page.getByTestId('ledger-scroller');
  await expect(scroller).toBeVisible();
  await expect(page.locator('[data-row-key]').first()).toBeVisible();
  return scroller;
}

test.describe('event log', () => {
  test('renders a window of rows, not every event', async ({ page, request }) => {
    await openArena(page, request);
    const scroller = await openLog(page);
    const rendered = await page.locator('[data-row-key]').count();
    const { scrollHeight, clientHeight } = await scroller.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
    expect(rendered, 'some rows are rendered').toBeGreaterThan(5);
    expect(rendered, 'but only a window of them').toBeLessThan(80);
    expect(scrollHeight, 'the full list is far taller than the panel').toBeGreaterThan(clientHeight * 3);
  });

  test('a row expands in place with Raw JSON, Esc collapses it, and a second Esc closes the drawer', async ({ page, request }) => {
    await openArena(page, request);
    await openLog(page);
    // Rows are virtualized, so pin one by key: .first() would re-resolve after the click scrolls.
    const key = await page.locator('[data-row-key]').nth(6).getAttribute('data-row-key');
    const row = page.locator(`[data-row-key="${key}"]`);
    const summary = row.locator('button[aria-expanded]');
    await expect(summary).toHaveAttribute('aria-expanded', 'false');
    await summary.click();
    await expect(summary).toHaveAttribute('aria-expanded', 'true');
    await expect(row.locator('dl')).toBeVisible();

    await row.getByRole('button', { name: /^Raw JSON of event \d+$/ }).click();
    await expect(row.locator('pre')).toContainText('"seq":');

    await page.keyboard.press('Escape');
    await expect(summary).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-row-key] dl')).toHaveCount(0);
    await expect(drawer(page), 'Esc only collapsed the row').toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toBeHidden();
  });

  test('clicking a state on the State Flow Map opens the log at its latest event', async ({ page, request }) => {
    await openArena(page, request, '&view=map');
    const node = page.getByTestId('state-flow-canvas').locator('.react-flow__node[data-id="TOOL_CALL"]');
    await expect(node).toBeVisible();
    await node.click();
    await expect(drawer(page)).toBeVisible();
    const open = page.locator('[data-row-key] button[aria-expanded="true"]');
    await expect(open).toHaveCount(1);
    await expect(open).toBeFocused();
    await expect(page.locator('[data-row-key]:has(button[aria-expanded="true"])')).toHaveAttribute('data-node', 'TOOL_CALL');
  });

  test('a constraint check inspector shows its P1-P4 verdict fields', async ({ page, request }) => {
    await openArena(page, request);
    const scroller = await openLog(page);
    await scroller.evaluate((el) => el.scrollTo(0, 0));
    let found = false;
    for (let i = 0; i < 60 && !found; i += 1) {
      const check = page.locator('[data-row-key] button[aria-expanded]', { hasText: 'constraint.check' }).first();
      if (await check.count()) {
        found = await check
          .click({ timeout: 2000 })
          .then(() => true)
          .catch(() => false);
      }
      if (!found) {
        await scroller.evaluate((el) => el.scrollBy(0, el.clientHeight * 0.8));
        await page.waitForTimeout(60);
      }
    }
    expect(found, 'a constraint.check row was reachable by scrolling').toBe(true);
    for (const label of ['property_id', 'verdict', 'agent_attempted', 'constraint']) {
      await expect(page.locator('[data-row-key] dl dt', { hasText: new RegExp(`^${label}$`) }).first()).toBeVisible();
    }
  });
});
