import type { Config } from './config.js';

/** One call to the agent routes. `path` starts after `/api/agent`. */
export interface ApiRequest {
  readonly method: 'GET' | 'POST' | 'DELETE';
  readonly path: string;
  readonly query?: Readonly<Record<string, string | number | undefined>>;
  readonly body?: Readonly<Record<string, unknown>>;
}

export interface ApiAnswer {
  readonly ok: boolean;
  /** What the agent reads: JSON, or one plain sentence when nothing answered. */
  readonly text: string;
}

export const DEFAULT_TIMEOUT_MS = 30_000;

const UNSURE =
  ' The change may or may not have been made: list what exists before trying again.';

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The API's error shape, less the request echo; the codes are the API's own. */
function refusal(config: Config, status: number, body: unknown) {
  if (typeof body !== 'object' || body === null || !('message' in body)) {
    return {
      status,
      message: `The PayBridge API at ${config.apiUrl} answered ${status} without saying why.`,
    };
  }
  const { code, message, details, requestId } = body as Record<string, unknown>;
  return { status, code, message, details, requestId };
}

async function send(
  config: Config,
  request: ApiRequest,
  timeoutMs: number,
): Promise<ApiAnswer> {
  const url = new URL(`${config.apiUrl}/api/agent${request.path}`);
  for (const [name, value] of Object.entries(request.query ?? {})) {
    if (value !== undefined) url.searchParams.set(name, String(value));
  }
  const unsure = request.method === 'GET' ? '' : UNSURE;
  let status: number;
  let text: string;
  try {
    const response = await fetch(url, {
      method: request.method,
      headers: {
        authorization: `Bearer ${config.agentKey}`,
        accept: 'application/json',
        ...(request.body && { 'content-type': 'application/json' }),
      },
      body: request.body && JSON.stringify(request.body),
      // The key goes to the configured address and nowhere it might point on to.
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    status = response.status;
    text = await response.text();
  } catch (error) {
    // The cause is not repeated: a fetch error can quote the request's headers.
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    return {
      ok: false,
      text: timedOut
        ? `The PayBridge API at ${config.apiUrl} did not answer within ${timeoutMs / 1000} seconds.${unsure}`
        : `Could not reach the PayBridge API at ${config.apiUrl}. Check PAYBRIDGE_API_URL and that the API is running.${unsure}`,
    };
  }
  if (status === 204) return { ok: true, text: JSON.stringify({ done: true }) };
  const body = parseJson(text);
  if (status < 200 || status >= 300)
    return { ok: false, text: JSON.stringify(refusal(config, status, body)) };
  if (body === undefined) {
    return {
      ok: false,
      text: `The address ${config.apiUrl} did not answer with JSON. Check that PAYBRIDGE_API_URL is the PayBridge API.${unsure}`,
    };
  }
  return { ok: true, text: JSON.stringify(body) };
}

/** Calls the PayBridge API with the Agent key; no answer it gives back holds the key. */
export function apiClient(config: Config, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return async (request: ApiRequest): Promise<ApiAnswer> => {
    const answer = await send(config, request, timeoutMs);
    return {
      ok: answer.ok,
      text: answer.text.replaceAll(config.agentKey, '[Agent key]'),
    };
  };
}
