import { NextResponse } from 'next/server';
import { pageHeaders } from './responses';

/**
 * Lets Next.js render a page under a policy with a nonce made for this
 * request: Next.js reads it from the request's policy and puts it on every
 * script it writes. The page must be rendered per request.
 *
 * `search` is the only query the page is rendered with, as Next.js writes the
 * query it renders with into the HTML; the browser keeps its address.
 */
export function noncePage(
  request: Request,
  policy: (nonce: string) => string,
  search: string,
): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const headers = pageHeaders(policy(nonce));
  const forwarded = new Headers(request.headers);
  forwarded.set('Content-Security-Policy', headers['Content-Security-Policy']!);
  const options = { request: { headers: forwarded }, headers };
  const url = new URL(request.url);
  if (url.search === search) return NextResponse.next(options);
  url.search = search;
  return NextResponse.rewrite(url, options);
}
