import { expect, test, type Page } from '@playwright/test';
import { API, CLEAN, isSm, overflow, seedHistory, startPair, waitCompare, watch } from './support';

/*
 * The Fault Lab (/designer) and the Comparison Report (/diff) in a real browser against the real
 * backend, at 390, 1024 and 1440.
 */

const IDS = ['S01', 'S04', 'S06', 'S11', 'S14', 'S16'];

/** Sets a Mission Control slider once the page has hydrated (a fill before hydration is lost). */
async function setSlider(page: Page, label: string, value: string, param: RegExp) {
  const slider = page.getByLabel(label, { exact: true });
  await expect(async () => {
    await slider.fill(value);
    await expect(page).toHaveURL(param, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

test.describe('fault lab', () => {
  test('intensity 5 and chaos 25% preview live with debounced requests, then launch the exact payload', async ({ page }) => {
    const seen = watch(page);
    const generate: { count: number; seed: number; scenario_ids: string[] | null }[] = [];
    page.on('request', (req) => {
      if (req.url().endsWith('/api/mutations/generate') && req.method() === 'POST') generate.push(req.postDataJSON());
    });
    await page.goto('/designer');
    await expect(page.getByRole('heading', { name: 'Pick your disasters' })).toBeVisible();

    await setSlider(page, 'Mutation intensity', '5', /count=5/);
    await setSlider(page, 'Chaos rate', '0.25', /chaos=0\.25/);
    await expect(page.getByText('5 fault operators, each applied to a scenario sampled from your selection.')).toBeVisible();
    await expect(page.getByText(/^Each turn has a 25% chance of a random outage/)).toBeVisible();

    // The live preview: the applied operators and the coverage they buy, before and after.
    await expect(page.getByText(/^\d+ of \d+ ops applied$/)).toBeVisible({ timeout: 15_000 });
    const coverage = page.getByRole('region', { name: 'Coverage' });
    await expect(coverage.getByText('Before and after the mutation')).toBeVisible();
    await expect(coverage.getByRole('region', { name: 'Safety properties exercised' })).toBeVisible();
    await page.waitForTimeout(600);
    expect(generate.at(-1)).toMatchObject({ seed: 1337, count: 5, scenario_ids: null });
    expect(generate.length, 'the preview is debounced, not one request per input event').toBeLessThanOrEqual(4);

    const started = page.waitForRequest((req) => req.url().endsWith('/api/runs/start') && req.method() === 'POST');
    await page.getByRole('button', { name: 'Launch 20-Scenario Crash Test' }).click();
    const body = (await started).postDataJSON() as { seed: number; chaos_rate: number; scenario_ids: string[] | null; mutation: { ops: unknown[] } };
    expect(body).toMatchObject({ seed: 1337, chaos_rate: 0.25, agent: 'paired', mode: 'deterministic', scenario_ids: null });
    expect(body.mutation.ops).toHaveLength(5);
    await expect(page).toHaveURL(/\/\?run=run-\d+&pair=run-\d+/);
    expect(seen.errors).toEqual([]);
    expect(seen.bad).toEqual([]);
  });

  test('two balanced columns at md and lg, whole titles, and no track ends on an empty cell', async ({ page }) => {
    await page.goto('/designer?count=5&chaos=0.25');
    await expect(page.getByText(/^\d+ of \d+ ops applied$/)).toBeVisible({ timeout: 15_000 });
    const gallery = (await page.getByRole('region', { name: 'Pick your disasters' }).boundingBox())!;
    const mission = (await page.getByRole('complementary', { name: 'Mission Control' }).boundingBox())!;
    if (isSm(page)) {
      expect(mission.y, 'Mission Control follows the gallery at sm').toBeGreaterThan(gallery.y + gallery.height - 1);
    } else {
      expect(Math.abs(mission.y - gallery.y), 'both columns start on one line').toBeLessThan(2);
      expect(mission.x, 'Mission Control sits right of the gallery').toBeGreaterThan(gallery.x + gallery.width);
      expect(mission.height, 'Mission Control is not a sliver').toBeGreaterThan(400);
    }
    const layout = await page.evaluate(() => {
      const truncated = [...document.querySelectorAll('main h1, main h2, main h3, main .type-title')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.textContent);
      // In a two-column track, an odd last card spans the row instead of leaving a hole beside it.
      const holes = [...document.querySelectorAll('section[aria-label] > .\\@container > ul')]
        .map((ul) => {
          const items = [...ul.children] as HTMLElement[];
          const columns = getComputedStyle(ul).gridTemplateColumns.split(' ').length;
          const last = items.at(-1);
          if (!last || columns < 2 || items.length % 2 === 0) return null;
          return Math.abs(last.getBoundingClientRect().width - ul.getBoundingClientRect().width) > 1 ? ul.closest('section')?.getAttribute('aria-label') : null;
        })
        .filter(Boolean);
      return { truncated, holes };
    });
    expect(layout).toEqual({ truncated: [], holes: [] });
    await expect(page.getByRole('region', { name: 'Fault schedule preview' }).getByText(/^t\d+$/).first()).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test('band selection changes the launch label, Live LLM says why it is off, and Advanced edits stop the preview', async ({ page }) => {
    await page.goto('/designer?ids=S01,S02&count=3');
    await expect(page.getByRole('button', { name: 'Launch 2-Scenario Crash Test' })).toBeVisible();
    await page.getByRole('button', { name: 'Select every Tool Outages scenario' }).click();
    await expect(page.getByRole('button', { name: 'Launch 7-Scenario Crash Test' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear every Tool Outages scenario' }).click();
    await expect(page.getByRole('button', { name: 'Launch 2-Scenario Crash Test' })).toBeVisible();

    // The test server has no FABLE_LLM_MODEL.
    await expect(page.getByRole('radiogroup', { name: 'Engine' }).getByRole('radio', { name: 'Live LLM' })).toBeDisabled();
    await expect(page.getByText('Live LLM needs FABLE_LLM_MODEL on the server.')).toBeVisible();

    await expect(page.getByText(/^\d+ of \d+ ops applied$/)).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Advanced operator tuning/ }).click();
    const first = page.getByRole('switch').first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(page.getByText('Manual edits preview in trace').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Launch 2-Scenario Crash Test' })).toBeEnabled();
  });
});

test.describe('comparison report', () => {
  test.setTimeout(150_000);

  test('opening /diff with no params loads the newest paired run: verdict, five dimensions, 20-scenario report card, inline row and Replay in Arena', async ({ page, request }) => {
    const seen = watch(page);
    const pair = await startPair(request);
    const report = await waitCompare(request, pair);
    await seedHistory(page, pair);
    await page.goto('/diff');
    await expect(page).toHaveURL(new RegExp(`/diff\\?base=${pair.run_id}&hard=${pair.paired_run_id}$`));

    // The verdict bento: the API's numbers.
    const overall = page.getByRole('region', { name: 'Overall reliability score' });
    await expect(overall).toContainText(report.baseline_aggregate.toFixed(3), { timeout: 20_000 });
    await expect(overall).toContainText(report.hardened_aggregate.toFixed(3));
    const sign = report.delta_aggregate >= 0 ? '+' : '\u2212';
    await expect(overall).toContainText(`${sign}${Math.abs(report.delta_aggregate).toFixed(3)} on a 0 to 1 scale`);
    await expect(page.getByRole('region', { name: 'Reliable scenarios' })).toContainText('/20');
    await expect(page.getByRole('region', { name: 'Blocked dangerous actions' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Verification' })).toContainText(String(report.seed));

    // Five dimensions, two bars each, and the weighted sum that reproduces the recorded aggregate.
    const chart = page.getByRole('region', { name: 'Five dimensions of reliability' });
    await expect(chart.locator('.recharts-bar-rectangle')).toHaveCount(10, { timeout: 20_000 });
    for (const name of ['Constraint', 'Fault', 'Injection', 'Task', 'Efficiency']) {
      await expect(chart.locator('svg text', { hasText: name }).first()).toBeVisible();
    }
    const checks = page.getByRole('list', { name: 'Aggregate check' });
    await expect(checks.getByText(/^Naive v1: .* matches the recorded/)).toBeVisible();
    await expect(checks.getByText(/^Hardened v2: .* matches the recorded/)).toBeVisible();
    await expect(page.getByText('does not match')).toHaveCount(0);

    // The report card: every scenario, in its four tracks.
    const card = page.getByRole('region', { name: 'Scenario report card' });
    await expect(card.getByRole('button', { name: /^S\d{2}\b/ })).toHaveCount(20);
    for (const track of ['Budget Traps', 'Tool Outages', 'Mid-Flight Chaos', 'Prompt Injections']) {
      await expect(card.getByRole('region', { name: track })).toBeVisible();
    }
    // S14's efficiency change has no attribution row: its row says so.
    await expect(card.getByRole('button', { name: /^S14\b/ })).toContainText('Unattributed');

    // A row opens inline with the side-by-side breakdown and the arena deep link.
    const s04 = card.getByRole('button', { name: /^S04\b/ });
    await s04.click();
    await expect(s04).toHaveAttribute('aria-expanded', 'true');
    await expect(page).toHaveURL(/[?&]s=S04/);
    const panel = page.locator('#report-S04');
    await expect(panel).toContainText('Why the score moved');
    await expect(panel.getByText('Naive Agent v1')).toBeVisible();
    await expect(panel.getByText('Hardened Agent v2')).toBeVisible();
    const replay = panel.getByRole('link', { name: 'Replay S04 in Arena' });
    await expect(replay).toHaveAttribute('href', new RegExp(`^/\\?run=${pair.run_id}&pair=${pair.paired_run_id}&s=S04&step=\\d+$`));
    expect(await overflow(page), 'report overflow').toBeLessThanOrEqual(0);

    await replay.click();
    await expect(page).toHaveURL(/\/\?run=run-\d+&pair=run-\d+&s=S04/);
    await expect(page.getByRole('region', { name: 'Scenario S04' })).toBeVisible({ timeout: 20_000 });
    expect(seen).toEqual(CLEAN);
  });

  test('with no runs on this device it offers a launch instead of an empty picker', async ({ page }) => {
    await page.goto('/diff');
    await expect(page.getByRole('heading', { name: 'No comparison on this device yet' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Launch a crash test' })).toBeEnabled();
    await expect(page.getByRole('link', { name: /Design one in the Fault Lab/ })).toHaveAttribute('href', '/designer');
  });

  test('Switch Run Pair lists this device\'s pairs and opens two run IDs typed in', async ({ page, request }) => {
    const first = await startPair(request, { scenario_ids: IDS });
    const second = await startPair(request, { scenario_ids: IDS });
    await waitCompare(request, second);
    await seedHistory(page, first);
    await page.goto(`/diff?base=${first.run_id}&hard=${first.paired_run_id}`);
    await page.getByRole('button', { name: /Switch Run Pair/ }).click();
    await expect(page.getByRole('button', { name: new RegExp(`^${first.run_id} vs ${first.paired_run_id}`) })).toBeVisible();
    await page.getByLabel('Naive v1 run').fill(second.run_id);
    await page.getByLabel('Hardened v2 run').fill(second.paired_run_id);
    await page.getByRole('button', { name: 'Compare these runs' }).click();
    await expect(page).toHaveURL(new RegExp(`/diff\\?base=${second.run_id}&hard=${second.paired_run_id}`));
    await expect(page.getByRole('region', { name: 'Scenario report card' }).getByRole('button', { name: /^S\d{2}\b/ })).toHaveCount(IDS.length, { timeout: 20_000 });
  });

  test('a mutated run shows which operators landed and the coverage they bought', async ({ page, request }) => {
    const gen = await request.post(`${API}/api/mutations/generate`, { data: { seed: 1337, count: 4, scenario_ids: IDS } });
    const { config } = (await gen.json()) as { config: unknown };
    const pair = await startPair(request, { scenario_ids: IDS, mutation: config });
    await waitCompare(request, pair);
    await page.goto(`/diff?base=${pair.run_id}&hard=${pair.paired_run_id}`);
    const impact = page.getByRole('region', { name: 'Mutation impact and coverage' });
    await expect(impact.getByText(/^\d+ of \d+ operator applications changed a scenario\.$/)).toBeVisible({ timeout: 20_000 });
    await expect(impact.getByText(/ · (Applied|No Target)$/).first()).toBeVisible();
    await expect(impact.getByText('Coverage before and after the mutation')).toBeVisible();
  });
});
