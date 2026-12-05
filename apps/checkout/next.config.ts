import type { NextConfig } from 'next';
import path from 'node:path';

// pnpm hoists dependencies at the repository root, outside this app.
const root = path.join(__dirname, '../..');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Addresses are exact: `/checkout/` is not found rather than redirected.
  skipTrailingSlashRedirect: true,
  // Keeps `next dev` from writing agent instructions into the app's folder.
  agentRules: false,
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default nextConfig;
