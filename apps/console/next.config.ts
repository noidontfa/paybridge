import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  // Workspace packages shipped as TypeScript source.
  transpilePackages: ['@paybridge/checkout-snippet'],
  // Minimal production server copied by apps/console/Dockerfile.
  // https://nextjs.org/docs/app/api-reference/config/next-config-js/output
  output: 'standalone',
  // pnpm hoists dependencies at the repo root, outside this app. Trace from
  // there so the standalone folder includes them.
  outputFileTracingRoot: path.join(__dirname, '../..'),
};

export default nextConfig;
