import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/*
 * Wave 3 tasks 3.3-3.6 in a real browser against the real backend: the Designer's live preview and
 * launch payload, the turn track and run minimap, the Fault injector tab, and the Diff Theater. Runs
 * at 390, 1024 and 1440 (one Playwright project each).
 */

const API = 'http://localhost:8001';
const IDS = ['S01', 'S04', 'S06', 'S11', 'S14', 'S16'];

interface Pair {
  run_id: string;
  paired_run_id: string;
}

async function startPair(request: APIRequestContext, data: Record<string, unknown> = {}): Promise<Pair> {
  const res = await request.post(`${API}/api/runs/start`, { data: { scenario_ids: IDS, ...data } });
  expect(res.ok()).toBe(true);
  return (await res.json()) as Pair;
}

async function waitCompare(request: APIRequestContext, pair: Pair) {
  await expect
    .poll(async () => (await request.get(`${API}/api/runs/${pair.run_id}/compare`)).status(), { timeout: 60_000 })
    .toBe(200);
  return (await (await request.get(`${API}/api/runs/${pair.run_id}/compare`)).json()) as {
    baseline_aggregate: number;
    hardened_aggregate: number;
    delta_aggregate: number;
  };
}

/**
 * At sm the Designer's panes are numbered disclosures; open one by its heading. At md and lg the
 * panes are always open, so there is nothing to do. The page renders after hydration, so wait for
 * the heading and retry the click until it has taken.
 */
async function openSection(page: Page, name: RegExp) {
  if ((page.viewportSize()?.width ?? 0) >= 768) return;
  const toggle = page.getByRole('button', { name }).first();
  await expect(toggle).toBeVisible();
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
  }).toPass();
}

test.describe('scenario designer', () => {
  test('previews live with one aborted-or-debounced request per burst, then launches the exact payload', async ({ page }) => {
    const generate: { count: number; seed: number; scenario_ids: string[] | null }[] = [];
    page.on('request', (req) => {
      if (req.url().endsWith('/api/mutations/generate') && req.method() === 'POST') generate.push(req.postDataJSON());
    });
    await page.goto('/designer');
    await openSection(page, /Run config/);

    const count = page.getByLabel('Mutation count');
    await expect(count).toHaveValue('0');
    await expect(page.getByText('0 means no mutation.')).toBeVisible();

    // A burst of keystrokes inside the 250ms window sends one request, for the final value.
    await count.click();
    await count.press('ControlOrMeta+a');
    await page.keyboard.type('12', { delay: 20 });
    await expect(page.getByText('12 operators applied to 12 scenarios sampled from the pool.')).toBeVisible();
    await expect.poll(() => generate.length).toBeGreaterThan(0);
    await page.waitForTimeout(600);
    expect(generate.length, 'one debounced request for the burst').toBe(1);
    expect(generate[0]).toEqual({ seed: 1337, count: 12, scenario_ids: null });

    await openSection(page, /Fault schedule/);
    await expect(page.getByText(/of 144 operators applied/)).toBeVisible();

    // Live LLM is disabled, with its reason, because the test server has no FABLE_LLM_MODEL.
    await expect(page.getByRole('radio', { name: 'Live LLM' })).toBeDisabled();
    await expect(page.getByText('Live LLM needs FABLE_LLM_MODEL on the server')).toBeVisible();

    const started = page.waitForRequest((req) => req.url().endsWith('/api/runs/start') && req.method() === 'POST');
    await page.getByRole('button', { name: 'Launch 20-scenario crash test' }).click();
    const body = (await started).postDataJSON() as Record<string, unknown>;
    expect(body).toMatchObject({ seed: 1337, agent: 'paired', mode: 'deterministic', scenario_ids: null, chaos_rate: 0 });
    expect((body.mutation as { ops: unknown[] }).ops).toHaveLength(12);
    await expect(page).toHaveURL(/\/\?run=run-\d+&pair=run-\d+/);
  });

  test('hand edits under Advanced stop the preview and say so; a bad value is caught inline', async ({ page }) => {
    await page.goto('/designer?count=3');
    await openSection(page, /Run config/);
    await expect(page.getByLabel('Mutation count')).toHaveValue('3');
    await page.getByRole('button', { name: 'Advanced' }).click();
    const first = page.getByRole('switch').first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(page.getByText('No preview \u2014 the effect appears in the trace.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Launch/ })).toBeEnabled();

    // Parameters are validated against the API's own ranges, next to the field, and block the launch.
    await first.click();
    await page.getByLabel('pct', { exact: true }).fill('95');
    await expect(page.getByText('pct must be at most 90.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Launch/ })).toBeDisabled();
    await expect(page.getByText('Fix the highlighted operator parameters.')).toBeVisible();
  });

  test('keeps the previous preview on screen with Recomputing… while the next one loads, and draws the overlay', async ({ page }) => {
    await page.route('**/api/mutations/generate', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.continue();
    });
    await page.goto('/designer?count=20');
    await openSection(page, /Fault schedule/);
    // Every scenario is a target at count 20, so S01's cap is tightened and the ruler shows it.
    await expect(page.getByText(/cap \$560\.00 → \$/)).toBeVisible({ timeout: 15_000 });
    await openSection(page, /Run config/);
    await page.getByLabel('Mutation count').fill('19');
    await expect(page.getByText('Recomputing…').first()).toBeVisible();
    await expect(page.getByText(/cap \$560\.00 → \$/), 'the prior preview stays visible').toBeVisible();
    await expect(page.getByText('Recomputing…')).toHaveCount(0, { timeout: 15_000 });
  });

  test('selecting a band and clearing scenarios changes the launch label and the null scenario_ids', async ({ page }) => {
    await page.goto('/designer?ids=S01,S02');
    await expect(page.getByRole('button', { name: 'Launch 2-scenario crash test' })).toBeVisible();
    await page.getByRole('button', { name: 'Select band Tool failures' }).click();
    await expect(page.getByRole('button', { name: 'Launch 7-scenario crash test' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear band Tool failures' }).click();
    await expect(page.getByRole('button', { name: 'Launch 2-scenario crash test' })).toBeVisible();
  });
});

test.describe('turn track, minimap and fault injector', () => {
  test('the track seeks from a turn, the minimap seeks a scenario, and the fault injector re-runs', async ({ page, request }, info) => {
    const pair = await startPair(request);
    await waitCompare(request, pair);
    await page.goto(`/?run=${pair.run_id}&pair=${pair.paired_run_id}&step=0&speed=16`);
    await expect(page.getByRole('status')).toContainText(/Stream complete|Replay complete/, { timeout: 60_000 });
    // Selecting a scenario in the rail moves the track to it.
    await page.getByRole('navigation', { name: 'Scenarios' }).getByRole('button', { name: /^S06:/ }).click();
    const isMd = (page.viewportSize()?.width ?? 0) >= 768;

    if (isMd) {
      const turns = page.getByRole('button', { name: /^S06 turn \d+$/ });
      await expect(turns.first()).toBeVisible();
      expect(await turns.count()).toBeGreaterThan(1);
      await turns.nth(1).click();
      await expect(turns.nth(1)).toHaveAttribute('aria-current', 'step');
      await expect(page.getByRole('slider', { name: 'Playhead knob' })).toBeVisible();
      for (const lane of ['state', 'tool', 'fault', 'check', 'outcome']) {
        await expect(page.getByRole('group', { name: `${lane} lane` })).toBeVisible();
      }
      const minimap = page.getByRole('group', { name: 'Run minimap' }).getByRole('button');
      await expect(minimap).toHaveCount(IDS.length);
      await minimap.nth(0).click();
      await expect(page.getByRole('group', { name: 'Run minimap' }).getByRole('button', { name: /^S01/ })).toHaveAttribute('aria-current', 'true');
    } else {
      await expect(page.getByRole('slider', { name: 'Playhead position' })).toBeVisible();
      await expect(page.locator('[data-fault-mark]').first()).toBeVisible();
    }

    // The keyboard (ignored while typing): speed, solo, step and the shortcut list.
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('3');
    await expect(page.getByRole('radio', { name: '16 times speed' })).toBeChecked();
    await page.keyboard.press('h');
    await expect(page.getByRole('radio', { name: 'Hardened only' })).toBeChecked();
    await page.keyboard.press('a');
    await expect(page.getByRole('radio', { name: 'Both' })).toBeChecked();
    const position = () =>
      isMd
        ? page.locator('[aria-current="step"]').first().getAttribute('aria-label')
        : page.getByRole('slider', { name: 'Playhead position' }).inputValue();
    const before = await position();
    await page.keyboard.press('ArrowRight');
    await expect.poll(position).not.toBe(before);
    // The shortcut list is the top of the panel: at md the panel is a drawer, closed until L opens it.
    const width = page.viewportSize()?.width ?? 0;
    if (width >= 768 && width < 1280) await page.keyboard.press('l');
    await page.keyboard.press('?');
    await page.keyboard.press('?');
    // The knob is the 16px quadrant target: dragging it across the ruler scrubs the playhead.
    if (isMd) {
      const knob = page.getByRole('slider', { name: 'Playhead knob' });
      const box = (await knob.boundingBox())!;
      // The minimap click above moved the track to S01; drag the knob to the last turn of whichever scenario is focused.
      const turns = page.getByRole('button', { name: /^S\d+ turn \d+$/ });
      const last = (await turns.last().boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(last.x + last.width / 2, box.y + box.height / 2, { steps: 6 });
      await page.mouse.up();
      await expect(turns.last()).toHaveAttribute('aria-current', 'step');
    }

    // F opens the fault injector.
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('f');
    const count = page.getByLabel('Mutation count');
    await expect(count).toBeVisible();
    await count.fill('3');
    await expect(page.getByText('3 operators applied to 3 scenarios sampled from the pool.')).toBeVisible();
    await expect(page.getByText(/\d+ of 9 ops applied/)).toBeVisible({ timeout: 10_000 });

    const started = page.waitForRequest((req) => req.url().endsWith('/api/runs/start') && req.method() === 'POST');
    await page.getByRole('button', { name: 'Re-run with these faults' }).click();
    const body = (await started).postDataJSON() as Record<string, unknown>;
    expect(body).toMatchObject({ seed: 1337, agent: 'paired', mode: 'deterministic', scenario_ids: IDS });
    expect((body.mutation as { ops: unknown[] }).ops).toHaveLength(3);
    await expect(page).toHaveURL(new RegExp(`run=(?!${pair.run_id})run-\\d+`));
    void info;
  });
});

test.describe('diff theater', () => {
  test('the verdict is the API\'s, the breakdown reproduces the aggregate, and a row opens inline', async ({ page, request }) => {
    const pair = await startPair(request);
    const report = await waitCompare(request, pair);
    await page.goto(`/diff?base=${pair.run_id}&hard=${pair.paired_run_id}`);

    await expect(page.getByTestId('aggregate-baseline')).toHaveText(report.baseline_aggregate.toFixed(3));
    await expect(page.getByTestId('aggregate-hardened')).toHaveText(report.hardened_aggregate.toFixed(3));
    const sign = report.delta_aggregate >= 0 ? '+' : '\u2212';
    await expect(page.getByTestId('aggregate-delta')).toContainText(`${sign}${Math.abs(report.delta_aggregate).toFixed(3)}`);

    // Sum of weight x mean equals the recorded aggregate, on both sides, with no "score mismatch".
    await expect(page.getByLabel('Aggregate integrity check').getByText(/Baseline:.*recorded/)).toContainText('matches');
    await expect(page.getByLabel('Aggregate integrity check').getByText(/Hardened:.*recorded/)).toContainText('matches');
    await expect(page.getByText('score mismatch')).toHaveCount(0);
    await expect(page.locator('[data-mark="baseline"]')).toHaveCount(5);
    await expect(page.locator('[data-mark="hardened"]')).toHaveCount(5);

    // The matrix is a grid: arrow keys move, Enter expands the row inline, with the arena link.
    const grid = page.getByRole('grid', { name: 'Score change per scenario and dimension' });
    await expect(grid).toBeVisible();
    const s01 = grid.locator('[data-row="S01"][data-dim="id"]');
    await s01.focus();
    await page.keyboard.press('ArrowRight');
    await expect(grid.locator('[data-row="S01"][data-dim="constraint_safety"]')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(grid.locator('[data-row="S04"][data-dim="constraint_safety"]')).toBeFocused();
    await page.keyboard.press('Enter');
    const detail = page.getByTestId('diff-detail');
    await expect(detail).toBeVisible();
    await expect(detail.getByRole('link', { name: /^Open in arena at turn \d+/ })).toHaveAttribute(
      'href',
      new RegExp(`^/\\?run=${pair.run_id}&pair=${pair.paired_run_id}&s=S04`),
    );
    await expect(detail.getByText('baseline', { exact: true })).toBeVisible();
    await expect(detail.getByText('hardened', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(detail).toHaveCount(0);

    // S14's efficiency delta has no attribution: its cell carries the amber notch.
    expect(await grid.locator('[data-row="S14"][data-unattributed="true"]').count()).toBeGreaterThan(0);
  });

  test('shows the run picker when params are missing, and the empty mutation state', async ({ page, request }) => {
    const pair = await startPair(request);
    await waitCompare(request, pair);
    await page.addInitScript(
      ([a, b]) => {
        const entry = (id: string, other: string, variant: string) => ({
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
        window.localStorage.setItem('fable.runs.v1', JSON.stringify([entry(a!, b!, 'baseline'), entry(b!, a!, 'hardened')]));
      },
      [pair.run_id, pair.paired_run_id],
    );
    await page.goto('/diff');
    await expect(page.getByRole('heading', { name: 'Pick runs to compare' })).toBeVisible();
    await expect(page.getByText('Paired runs on this device')).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(`${pair.run_id} → ${pair.paired_run_id}`) })).toHaveAttribute(
      'href',
      `/diff?base=${pair.run_id}&hard=${pair.paired_run_id}`,
    );
    await page.getByLabel('Baseline run id').fill(pair.run_id);
    await page.getByLabel('Hardened run id').fill(pair.paired_run_id);
    await page.getByRole('button', { name: 'Compare' }).click();
    await expect(page).toHaveURL(/\/diff\?base=run-\d+&hard=run-\d+/);
    await expect(page.getByText('This run had no mutations.')).toBeVisible({ timeout: 20_000 });
  });

  test('a mutated run renders the applied matrix and the coverage table', async ({ page, request }) => {
    const gen = await request.post(`${API}/api/mutations/generate`, { data: { seed: 1337, count: 4, scenario_ids: IDS } });
    const { config } = (await gen.json()) as { config: unknown };
    const pair = await startPair(request, { mutation: config });
    await waitCompare(request, pair);
    await page.goto(`/diff?base=${pair.run_id}&hard=${pair.paired_run_id}`);
    const applied = page.getByRole('grid', { name: 'Mutation operators applied per scenario' });
    await expect(applied).toBeVisible({ timeout: 20_000 });
    await expect(applied.getByRole('gridcell').first()).toBeVisible();
    await applied.getByRole('gridcell').first().click();
    await expect(page.getByText(/\u00b7 (tighten_budget|add_latency|inject_conflict|swap_fault) \u00b7 /)).toBeVisible();
    await expect(page.getByRole('table', { name: /Coverage before and after/ })).toBeVisible();
  });
});

test.describe('responsive', () => {
  test('no view scrolls sideways at this width', async ({ page, request }) => {
    const gen = await request.post(`${API}/api/mutations/generate`, { data: { seed: 1337, count: 12, scenario_ids: IDS } });
    const { config } = (await gen.json()) as { config: unknown };
    const pair = await startPair(request, { mutation: config });
    await waitCompare(request, pair);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    await page.goto('/designer?count=12');
    await openSection(page, /Run config/);
    await openSection(page, /Coverage/);
    await expect(page.getByLabel('Mutation count')).toHaveValue('12');
    expect(await overflow(), 'designer').toBeLessThanOrEqual(0);

    await page.goto(`/diff?base=${pair.run_id}&hard=${pair.paired_run_id}&s=S16`);
    await expect(page.getByTestId('diff-detail')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('grid', { name: 'Mutation operators applied per scenario' })).toBeVisible({ timeout: 20_000 });
    expect(await overflow(), 'diff').toBeLessThanOrEqual(0);

    await page.goto(`/?run=${pair.run_id}&pair=${pair.paired_run_id}&step=0&speed=16`);
    await expect(page.getByRole('status')).toContainText(/Stream complete|Replay complete/, { timeout: 60_000 });
    expect(await overflow(), 'arena').toBeLessThanOrEqual(0);
  });
});