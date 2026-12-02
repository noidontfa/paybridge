/**
 * Checks the real stack the Test Gateway screenshots need is up, and stops with a
 * clear message if not. Run first by `pnpm docs:screenshots:all`, so a missing
 * stack fails before anything is regenerated.
 */
const SHOP_URL = process.env.SAMPLE_SHOP_URL ?? 'http://localhost:5175';
const CONSOLE_URL = process.env.CONSOLE_URL ?? 'http://localhost:8888';

const down: string[] = [];
for (const [name, url] of [
  ['sample shop', SHOP_URL],
  ['Console (real mode)', CONSOLE_URL],
] as const) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(5000) });
  } catch {
    down.push(`${name} at ${url}`);
  }
}

if (down.length > 0) {
  console.error(
    `Not reachable: ${down.join(', ')}.\nStart the real stack first (pnpm docker:up && pnpm db:seed && pnpm dev); see apps/sample-shop/README.md.\nMock-mode shots alone: pnpm docs:screenshots.`,
  );
  process.exit(1);
}

export {};
