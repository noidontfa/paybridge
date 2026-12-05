import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';
import { tailwind } from './src/test-gateway/stylesheet';

// Bundles what is built outside Next.js into dist/public/:
//   paybridge.js  the SDK (served at /v1/paybridge.js and /v<version>/paybridge.js)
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

/** A stylesheet imported by the SDK is its text, for a Shadow DOM. */
const cssText: esbuild.Plugin = {
  name: 'css-text',
  setup(build) {
    build.onLoad({ filter: /\.css$/ }, async ({ path }) => {
      const { code } = await esbuild.transform(await readFile(path, 'utf8'), { loader: 'css', minify: !watch });
      return { contents: code.trim(), loader: 'text' };
    });
  },
};

/** The SDK is built with Preact, which also stands in for React under the shared price card (ADR 0016). */
const sdk: esbuild.BuildOptions = {
  ...browser,
  entryPoints: ['src/sdk/index.tsx'],
  outfile: 'dist/public/paybridge.js',
  jsx: 'automatic',
  alias: {
    react: 'preact/compat',
    'react-dom': 'preact/compat',
    'react/jsx-runtime': 'preact/compat/jsx-runtime',
  },
  plugins: [cssText],
};

const builds: esbuild.BuildOptions[] = [
  sdk,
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
