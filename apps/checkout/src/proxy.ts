import { NextResponse } from 'next/server';
import { readReturnLink, returnPageUrl } from './return/return-context';
import { deployment } from './server/deployment';
import { noncePage } from './server/nonce-page';
import { returnPagePolicy } from './server/policies';
import { methodNotAllowed, notFound } from './server/responses';

/**
 * Everything is read-only, except the Test Gateway's form (see the matcher).
 * Addresses are exact: Next.js would serve `/checkout/` as `/checkout`. The
 * pages Next.js renders get their policy, and its nonce, here.
 */
export function proxy(request: Request): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed();
  const url = new URL(request.url);
  if (url.pathname !== '/' && url.pathname.endsWith('/')) return notFound();
  return url.pathname === '/return' ? returnPage(request, url) : NextResponse.next();
}

/** Rendered with the link back alone: the gateway's own parameters are never echoed. */
function returnPage(request: Request, url: URL): Response {
  const { apiUrl } = deployment().publicConfig;
  const link = readReturnLink(url);
  const search = link ? new URL(returnPageUrl(url.origin, link)).search : '';
  return noncePage(request, (nonce) => returnPagePolicy(apiUrl, nonce), search);
}

// `/test-gateway/<Attempt Key>` answers for its own methods.
export const config = { matcher: ['/((?!test-gateway/[^/]+$).*)'] };
