import { checkoutApi } from '../shared/api';
import type { Deployment } from './deployment';

// The Content-Security-Policies of the checkout page and the return page, and
// the API question that decides who may frame the checkout.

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
        headers: { ...(init?.headers as Record<string, string>), Origin: publicConfig.checkoutUrl },
      }),
  });
  try {
    return [...(await api.frameAncestors())].filter(isOrigin);
  } catch {
    return [];
  }
}

/**
 * The checkout page's Content-Security-Policy: framed only by the key's
 * allowed origins (none when the key or host page is refused), scripts only
 * from this app and Stripe.js, and requests only to the API and Stripe's
 * (the CLIENT_SDK NextAction, ADR 0003; the hosts Stripe documents for it).
 */
export function checkoutPagePolicy(ancestors: readonly string[], apiUrl: string): string {
  return [
    `default-src 'self'`,
    `script-src 'self' https://js.stripe.com`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: https://*.stripe.com`,
    `frame-src https://js.stripe.com https://hooks.stripe.com`,
    `connect-src ${apiUrl} https://api.stripe.com`,
    `frame-ancestors ${ancestors.length > 0 ? ancestors.join(' ') : "'none'"}`,
    `base-uri 'none'`,
    `form-action 'none'`,
  ].join('; ');
}

/** The return page's policy: top level only, scripts from this app, requests to the API. */
export function returnPagePolicy(apiUrl: string): string {
  return [
    `default-src 'self'`,
    `script-src 'self'`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data:`,
    `connect-src ${apiUrl}`,
    `frame-ancestors 'none'`,
    `base-uri 'none'`,
    `form-action 'none'`,
  ].join('; ');
}

function isOrigin(value: string): boolean {
  return URL.canParse(value) && new URL(value).origin === value;
}
