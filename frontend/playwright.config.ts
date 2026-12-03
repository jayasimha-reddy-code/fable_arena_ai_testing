import { defineConfig } from '@playwright/test';

/**
 * End-to-end and performance checks run against a production build served on :3000 and a backend
 * on :8001 that writes to a throwaway DuckDB (`e2e/serve_api.py`), never to `data/`. The web build
 * must be made with `NEXT_PUBLIC_FABLE_API_BASE=http://localhost:8001`; see `npm run e2e`.
 *
 * One project per breakpoint in the Project FABLE contract: 390 (sm), 1024 (md), 1440 (lg).
 */
const API_PORT = 8001;
const WEB_PORT = 3000;

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    channel: 'chrome',
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'off',
  },
  projects: [
    { name: 'lg-1440', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'md-1024', use: { viewport: { width: 1024, height: 800 } } },
    {
      name: 'sm-390',
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 },
    },
  ],
  webServer: [
    {
      command: 'uv run --project .. python e2e/serve_api.py',
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'npm run start',
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
