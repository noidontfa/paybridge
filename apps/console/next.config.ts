import createMDX from '@next/mdx';
import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  // The docs screenshot run uses its own folder, so it can start while the real
  // Console (which holds the lock on .next) is running.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Docs pages are MDX files (src/features/docs/content).
  pageExtensions: ['js', 'jsx', 'md', 'mdx', 'ts', 'tsx'],
  // Workspace packages shipped as TypeScript source.
  transpilePackages: [
    '@paybridge/checkout-snippet',
    '@paybridge/price-card',
    '@paybridge/realtime',
    '@paybridge/ui',
  ],
  // Minimal production server copied by apps/console/Dockerfile.
  // https://nextjs.org/docs/app/api-reference/config/next-config-js/output
  output: 'standalone',
  // pnpm hoists dependencies at the repo root, outside this app. Trace from
  // there so the standalone folder includes them.
  outputFileTracingRoot: path.join(__dirname, '../..'),
};

// Plugins are given by name: Turbopack cannot take functions.
const withMDX = createMDX({ options: { remarkPlugins: ['remark-gfm'] } });

export default withMDX(nextConfig);
