import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';
import { tailwind } from './src/test-gateway/stylesheet';

// Bundles the scripts browsers load, outside Next.js, into dist/public/:
//   paybridge.js  the SDK (served at /v1/paybridge.js and /v<version>/paybridge.js)
//   checkout.js   the checkout page's script
//   return.js     the return page's script (after a redirect gateway)
// and into dist/public/test-gateway/ the Test Gateway page's stylesheet and
// fonts. `pnpm build` then runs `next build`. `--watch` (pnpm dev) rebuilds the
// bundles on change and runs `next dev` beside them.

const watch = process.argv.includes('--watch');

const browser: esbuild.BuildOptions = {
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  legalComments: 'none',
  logLevel: 'info',
};

const builds: esbuild.BuildOptions[] = [
  { ...browser, entryPoints: ['src/sdk/index.ts'], outfile: 'dist/public/paybridge.js' },
  { ...browser, entryPoints: ['src/page/main.ts'], outfile: 'dist/public/checkout.js' },
  { ...browser, entryPoints: ['src/return/main.ts'], outfile: 'dist/public/return.js' },
  {
    entryPoints: ['src/test-gateway/page.css'],
    outfile: 'dist/public/test-gateway/page.css',
    bundle: true,
    minify: !watch,
    loader: { '.woff2': 'file' },
    assetNames: '[name]-[hash]',
    plugins: [tailwind],
    logLevel: 'info',
  },
];

if (watch) {
  const contexts = await Promise.all(builds.map((options) => esbuild.context(options)));
  // Every bundle exists before the app is up; later changes are picked up by `watch`.
  await Promise.all(contexts.map((context) => context.rebuild()));
  await Promise.all(contexts.map((context) => context.watch()));
  const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
  const server = spawn(
    process.execPath,
    [next, 'dev', '-H', process.env.HOST || '0.0.0.0', '-p', process.env.PORT || '3200'],
    { stdio: 'inherit' },
  );
  server.on('exit', (code) => process.exit(code ?? 0));
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.kill(signal));
} else {
  await Promise.all(builds.map((options) => esbuild.build(options)));
}
