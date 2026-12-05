import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The browser bundles `build.ts` writes to dist/public. They are bundled on
// their own, outside Next.js, and read from the app's folder.

export type Bundle = 'paybridge.js' | 'checkout.js' | 'return.js';

const read = new Map<Bundle, string>();

/** Kept once read in production; read afresh in development, where they are rebuilt. */
export function bundle(name: Bundle): string {
  const kept = read.get(name);
  if (kept !== undefined) return kept;
  const source = readFileSync(join(/* turbopackIgnore: true */ process.cwd(), 'dist/public', name), 'utf8');
  if (process.env.NODE_ENV === 'production') read.set(name, source);
  return source;
}
