import { NextResponse } from 'next/server';
import { readReturnLink, returnPageUrl } from './return/return-context';
import { deployment } from './server/deployment';
import { noncePage } from './server/nonce-page';
import {
  checkoutPagePolicy,
  frameAncestors,
  returnPagePolicy,
} from './server/policies';
import { methodNotAllowed, notFound } from './server/responses';

/**
 * Everything is read-only, except the Test Gateway's form (see the matcher).
 * Addresses are exact: Next.js would serve `/checkout/` as `/checkout`. The
 * pages Next.js renders get their policy, and its nonce, here.
 */
export async function proxy(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return methodNotAllowed();
  const url = new URL(request.url);
  if (url.pathname !== '/' && url.pathname.endsWith('/')) return notFound();
  if (url.pathname === '/checkout') return checkoutPage(request, url);
  if (url.pathname === '/return') return returnPage(request, url);
  return NextResponse.next();
}

/** Framed only by whom the API says; rendered with its key and host origin alone. */
async function checkoutPage(request: Request, url: URL): Promise<Response> {
  const current = deployment();
  const key = url.searchParams.get('key');
  const hostOrigin = url.searchParams.get('hostOrigin');
  const ancestors = await frameAncestors(current, key, hostOrigin);
  const rendered = new URLSearchParams();
  if (key !== null) rendered.set('key', key);
  if (hostOrigin !== null) rendered.set('hostOrigin', hostOrigin);
  return noncePage(
    request,
    (nonce) =>
      checkoutPagePolicy(
        ancestors,
        current.publicConfig.apiUrl,
        current.realtimeUrl,
        nonce,
      ),
    rendered.size > 0 ? `?${rendered.toString()}` : '',
  );
}

/** Rendered with the link back alone: the gateway's own parameters are never echoed. */
function returnPage(request: Request, url: URL): Response {
  const { publicConfig, realtimeUrl } = deployment();
  const link = readReturnLink(url);
  const search = link ? new URL(returnPageUrl(url.origin, link)).search : '';
  return noncePage(
    request,
    (nonce) => returnPagePolicy(publicConfig.apiUrl, realtimeUrl, nonce),
    search,
  );
}

// `/test-gateway/<Attempt Key>` answers for its own methods.
export const config = { matcher: ['/((?!test-gateway/[^/]+$).*)'] };
