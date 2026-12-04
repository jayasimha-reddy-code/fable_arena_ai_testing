import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The Playwright suite builds into its own folder (playwright.config.ts), so it never replaces
  // the regular `.next` build or the dev server's output.
  distDir: process.env.FABLE_NEXT_DIST_DIR || '.next',
  // Build from frontend/: keeps Turbopack from inferring a root from a stray lockfile higher up.
  turbopack: { root: process.cwd() },
  // Browsers still probe /favicon.ico on some navigations (back and forward); answer with the app icon.
  async rewrites() {
    return [{ source: '/favicon.ico', destination: '/icon.svg' }];
  },
};

export default nextConfig;
