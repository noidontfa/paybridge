/**
 * The BFF's connection ticket route (ADR 0018). It calls the API like any
 * forwarded request (bearer token from the httpOnly cookie, one refresh, the
 * chosen Organization and Mode), but builds the answer itself, so that nothing
 * but the ticket reaches the browser.
 */
import { forwardToApi, type ForwardOptions } from './bff-proxy';

const PATH = ['internal', 'realtime', 'ticket'];

export async function forwardRealtimeTicket(request: Request, options: ForwardOptions): Promise<Response> {
  const upstream = await forwardToApi(request, PATH, options);
  // A refusal carries no token, and the browser needs its code.
  if (!upstream.ok) return upstream;
  const ticket = ((await upstream.json().catch(() => undefined)) as { ticket?: unknown } | undefined)?.ticket;
  const headers = new Headers({ 'cache-control': 'no-store' });
  // A refreshed session's cookies still have to reach the browser.
  for (const cookie of upstream.headers.getSetCookie()) headers.append('set-cookie', cookie);
  if (typeof ticket !== 'string') return Response.json({ message: 'The API gave no ticket.' }, { status: 502, headers });
  return Response.json({ ticket }, { headers });
}
