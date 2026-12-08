// The plain answers shared by the app's route handlers.

export const SHORT_CACHE = 'public, max-age=300';
export const LONG_CACHE = 'public, max-age=31536000, immutable';

export function respond(
  status: number,
  contentType: string,
  body: string | Uint8Array<ArrayBuffer>,
  headers: Record<string, string> = {},
): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': contentType, ...headers },
  });
}

export function script(
  body: string,
  cacheControl: string,
  headers: Record<string, string> = {},
): Response {
  return respond(200, 'text/javascript; charset=utf-8', body, {
    'Cache-Control': cacheControl,
    ...headers,
  });
}

/** A page's headers: its own policy; never cached, never leaking its address. */
export function pageHeaders(policy: string): Record<string, string> {
  return {
    'Content-Security-Policy': policy,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  };
}

export function html(status: number, body: string, policy: string): Response {
  return respond(status, 'text/html; charset=utf-8', body, pageHeaders(policy));
}

export const notFound = (): Response => respond(404, 'text/plain', 'Not found');

export const methodNotAllowed = (): Response =>
  respond(405, 'text/plain', 'Method not allowed');
