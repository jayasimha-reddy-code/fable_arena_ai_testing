import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';

/*
 * Shared helpers for the Playwright suites. The backend is `e2e/serve_api.py` on :8001 (a throwaway
 * DuckDB) and the web build is the one playwright.config.ts makes for :3100.
 */

export const API = 'http://localhost:8001';

export const widthOf = (page: Page) => page.viewportSize()?.width ?? 0;
/** Below md (768px): the phone layout. */
export const isSm = (page: Page) => widthOf(page) < 768;
/** lg (1280px) and up: the scenario sidebar is docked. */
export const isLg = (page: Page) => widthOf(page) >= 1280;

export interface Watch {
  errors: string[];
  failed: string[];
  bad: string[];
}

/** Console errors, uncaught exceptions (where a hydration mismatch shows up), failed requests and 4xx/5xx. */
export function watch(page: Page): Watch {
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

export const CLEAN: Watch = { errors: [], failed: [], bad: [] };

export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export interface Pair {
  run_id: string;
  paired_run_id: string;
}

export async function startPair(request: APIRequestContext, data: Record<string, unknown> = {}): Promise<Pair> {
  const res = await request.post(`${API}/api/runs/start`, { data });
  expect(res.ok()).toBe(true);
  return (await res.json()) as Pair;
}

export interface CompareReport {
  baseline_aggregate: number;
  hardened_aggregate: number;
  delta_aggregate: number;
  seed: number;
}

/** Waits until both runs have finished and returns the API's comparison. */
export async function waitCompare(request: APIRequestContext, pair: Pair): Promise<CompareReport> {
  await expect
    .poll(async () => (await request.get(`${API}/api/runs/${pair.run_id}/compare`)).status(), { timeout: 90_000 })
    .toBe(200);
  return (await (await request.get(`${API}/api/runs/${pair.run_id}/compare`)).json()) as CompareReport;
}

export interface Wire {
  type: string;
  seq: number;
  trace_hash?: string;
}

/** The persisted events of one finished run, read straight from the API stream. */
export async function readStream(request: APIRequestContext, runId: string): Promise<Wire[]> {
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
  return events.filter((e) => e.type !== 'heartbeat');
}

export const arenaUrl = (pair: Pair, extra = '') => `/?run=${pair.run_id}&pair=${pair.paired_run_id}${extra}`;

/** The honest lifecycle pill of the arena (the visible one: md and sm each render their own). */
export const livePill = (page: Page): Locator => page.getByTestId('live-pill').filter({ visible: true });

/** Waits until the arena has every event of both runs, so the replay is no longer live. */
export async function waitRecorded(page: Page, timeout = 60_000) {
  await expect(livePill(page)).toHaveText(/Replaying Recorded Run|Recorded Run/, { timeout });
}

/** The replay transport (the one in view: the race bar at md and lg, the bottom bar at sm). */
export const transport = (page: Page): Locator => page.getByRole('group', { name: 'Replay controls' }).filter({ visible: true });

export async function jumpToEnd(page: Page) {
  await transport(page).getByRole('button', { name: 'Jump to end' }).click();
  await expect(livePill(page)).toHaveText('Recorded Run · at the end');
}

/** Seeds `fable.runs.v1` with one paired launch, the way the app records a launch from this device. */
export async function seedHistory(page: Page, pair: Pair, extra: Record<string, unknown> = {}) {
  await page.addInitScript(
    ([a, b, more]) => {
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
        ...more,
      });
      if (!window.localStorage.getItem('fable.runs.v1')) {
        window.localStorage.setItem('fable.runs.v1', JSON.stringify([entry(a, b, 'baseline'), entry(b, a, 'hardened')]));
      }
    },
    [pair.run_id, pair.paired_run_id, extra] as const,
  );
}
