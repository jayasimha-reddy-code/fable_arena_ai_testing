import { defineConfig } from '@playwright/test';

/**
 * End-to-end and performance checks run against their own production build and their own backend,
 * so they never touch the dev server on :3000, the API on :8000, or `data/`:
 *
 * - API on :8001: the real FastAPI app on a throwaway DuckDB (`e2e/serve_api.py`), with CORS opened
 *   to the e2e origin.
 * - Web on :3100: `next build` into `.next-e2e` with `NEXT_PUBLIC_FABLE_API_BASE` pointing at :8001,
 *   then `next start`. The regular `.next` build is left alone.
 *
 * One project per breakpoint in the Project FABLE contract: 390 (sm), 1024 (md), 1440 (lg).
 */
const API = 'http://localhost:8001';
const API_PORT = 8001;
const WEB_PORT = 3100;
const WEB = `http://localhost:${WEB_PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    channel: 'chrome',
    baseURL: WEB,
    trace: 'off',
  },
  projects: [
    { name: 'lg-1440', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'md-1024', use: { viewport: { width: 1024, height: 768 } } },
    {
      name: 'sm-390',
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 },
    },
  ],
  webServer: [
    {
      command: 'uv run --project .. python e2e/serve_api.py',
      url: `${API}/api/health`,
      env: { FABLE_CORS_ORIGINS: `${WEB},http://127.0.0.1:${WEB_PORT}` },
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: `npx next build && npx next start --port ${WEB_PORT}`,
      url: WEB,
      env: { NEXT_PUBLIC_FABLE_API_BASE: API, FABLE_NEXT_DIST_DIR: '.next-e2e' },
      reuseExistingServer: true,
      timeout: 300_000,
    },
  ],
});
