import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The browser bundles `build.ts` writes to dist/public. They are bundled on
// their own, outside Next.js, and read from the app's folder, as are the
// frozen ones.

export type Bundle = 'paybridge.js';

/**
 * Earlier releases of the SDK, still served to the pages that pin them: each
 * one the very bundle that was released, kept in frozen/. Never rebuilt or
 * edited.
 */
export const FROZEN_VERSIONS = ['1.0.0'] as const;

export type FrozenVersion = (typeof FROZEN_VERSIONS)[number];

const read = new Map<string, string>();

/** Kept once read in production; read afresh in development, where they are rebuilt. */
export function bundle(name: Bundle): string {
  return source('dist/public', name);
}

export function frozenBundle(version: FrozenVersion): string {
  return source('frozen', `paybridge-${version}.js`);
}

function source(folder: 'dist/public' | 'frozen', name: string): string {
  const path = join(/* turbopackIgnore: true */ process.cwd(), folder, name);
  const kept = read.get(path);
  if (kept !== undefined) return kept;
  const text = readFileSync(/* turbopackIgnore: true */ path, 'utf8');
  if (process.env.NODE_ENV === 'production') read.set(path, text);
  return text;
}
