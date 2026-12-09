import { checkoutApi } from '../shared/api';
import type { Deployment } from './deployment';

// The Content-Security-Policies of the checkout page and the return page, and
// the API question that decides who may frame the checkout. `src/proxy.ts`
// gives each page its policy (`nonce-page.ts`).

/** Asks the API, as the checkout app, which websites may frame the page. */
export async function frameAncestors(
  { publicConfig, internalApiUrl }: Deployment,
  key: string | null,
  hostOrigin: string | null,
): Promise<string[]> {
  if (!key || !hostOrigin || !isOrigin(hostOrigin)) return [];
  const api = checkoutApi({
    apiUrl: internalApiUrl,
    publishableKey: key,
    hostOrigin,
    fetch: (input, init) =>
      fetch(input, {
        ...init,
        headers: {
          ...(init?.headers as Record<string, string>),
          Origin: publicConfig.checkoutUrl,
        },
      }),
  });
  try {
    return [...(await api.frameAncestors())].filter(isOrigin);
  } catch {
    return [];
  }
}

/** Where the pages' own requests may go besides the API (null: no realtime app). */
const alsoTo = (realtimeUrl: string | null) =>
  realtimeUrl ? ` ${realtimeUrl}` : '';

/**
 * The checkout page's Content-Security-Policy: framed only by the key's
 * allowed origins (none when the key or host page is refused), scripts only
 * from this app and Stripe.js, and requests only to the API, the realtime app and Stripe's
 * (the CLIENT_SDK NextAction, ADR 0003; the hosts Stripe documents for it).
 */
export function checkoutPagePolicy(
  ancestors: readonly string[],
  apiUrl: string,
  realtimeUrl: string | null,
  nonce: string,
): string {
  return [
    `default-src 'self'`,
    `script-src 'self' https://js.stripe.com ${inlineScripts(nonce)}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: https://*.stripe.com`,
    `frame-src https://js.stripe.com https://hooks.stripe.com`,
    `connect-src ${apiUrl} https://api.stripe.com${alsoTo(realtimeUrl)}${development ? " 'self'" : ''}`,
    `frame-ancestors ${ancestors.length > 0 ? ancestors.join(' ') : "'none'"}`,
    `base-uri 'none'`,
    `form-action 'none'`,
  ].join('; ');
}

/**
 * The return page's policy: top level only, scripts from this app, requests to
 * the API and the realtime app.
 */
export function returnPagePolicy(
  apiUrl: string,
  realtimeUrl: string | null,
  nonce: string,
): string {
  return [
    `default-src 'self'`,
    `script-src 'self' ${inlineScripts(nonce)}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data:`,
    `connect-src ${apiUrl}${alsoTo(realtimeUrl)}${development ? " 'self'" : ''}`,
    `frame-ancestors 'none'`,
    `base-uri 'none'`,
    `form-action 'none'`,
  ].join('; ');
}

/** `next dev` only: React evaluates code, and reloads over a socket to this app. */
const development = process.env.NODE_ENV === 'development';

/** The inline scripts Next.js writes into a page, and no others: those carrying the nonce. */
function inlineScripts(nonce: string): string {
  return `'nonce-${nonce}'${development ? " 'unsafe-eval'" : ''}`;
}

/** An origin and nothing more (no path, query or hash). */
export function isOrigin(value: string): boolean {
  return URL.canParse(value) && new URL(value).origin === value;
}
