import { NextResponse } from 'next/server';
import { methodNotAllowed, notFound } from './server/responses';

/**
 * Everything is read-only, except the Test Gateway's form (see the matcher).
 * Addresses are exact: Next.js would serve `/checkout/` as `/checkout`.
 */
export function proxy(request: Request): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') return methodNotAllowed();
  const { pathname } = new URL(request.url);
  return pathname !== '/' && pathname.endsWith('/') ? notFound() : NextResponse.next();
}

// `/test-gateway/<Attempt Key>` answers for its own methods.
export const config = { matcher: ['/((?!test-gateway/[^/]+$).*)'] };
