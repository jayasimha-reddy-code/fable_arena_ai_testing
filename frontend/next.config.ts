import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Build from frontend/: keeps Turbopack from inferring a root from a stray lockfile higher up.
  turbopack: { root: process.cwd() },
};

export default nextConfig;
