import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LONG_CACHE, notFound, respond, SHORT_CACHE } from './responses';

// The Test Gateway page's stylesheet and fonts, which `build.ts` writes to
// dist/public/test-gateway/. The page's policy allows both from this app only.

/** The stylesheet, and the fonts it names (their names carry a hash of their content). */
const KINDS = {
  css: { contentType: 'text/css; charset=utf-8', cache: SHORT_CACHE },
  woff2: { contentType: 'font/woff2', cache: LONG_CACHE },
} as const;

export function serveTestGatewayAsset(file: string): Response {
  // A plain file name only: nothing that could leave the folder.
  const kind = /^[\w-]+\.(css|woff2)$/.exec(file)?.[1] as
    keyof typeof KINDS | undefined;
  if (!kind) return notFound();
  let content: Uint8Array<ArrayBuffer>;
  try {
    content = new Uint8Array(
      readFileSync(
        join(
          /* turbopackIgnore: true */ process.cwd(),
          'dist/public/test-gateway',
          file,
        ),
      ),
    );
  } catch {
    return notFound();
  }
  const { contentType, cache } = KINDS[kind];
  return respond(200, contentType, content, {
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
  });
}
