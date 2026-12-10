/**
 * How the Console Assistant reaches PayBridge: the operator read routes under
 * `/internal`, with the signed-in User's own session (ADR 0019). Organization
 * and Mode are fixed when the session is made, never chosen by the model.
 */
export interface ConsoleApi {
  get(path: string, query?: Record<string, QueryValue>): Promise<ApiResponse>;
}

export type QueryValue = string | number | boolean | undefined;

export interface ApiResponse {
  readonly status: number;
  readonly body: unknown;
}

/** One HTTP request the tools made, for traces and the read-only check. */
export interface ApiRequestRecord {
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly ms: number;
}

export interface HttpConsoleApiOptions {
  readonly baseUrl: string;
  readonly accessToken: string;
  readonly mode: 'TEST' | 'LIVE';
  readonly onRequest?: (record: ApiRequestRecord) => void;
}

/** A ConsoleApi over HTTP, as the BFF calls the API (Bearer token + `x-mode`). */
export function httpConsoleApi(options: HttpConsoleApiOptions): ConsoleApi {
  return {
    async get(path, query = {}) {
      const url = new URL(path, options.baseUrl);
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
      const started = performance.now();
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          authorization: `Bearer ${options.accessToken}`,
          'x-mode': options.mode,
          accept: 'application/json',
        },
      });
      const text = await res.text();
      options.onRequest?.({
        method: 'GET',
        path: url.pathname,
        status: res.status,
        ms: Math.round(performance.now() - started),
      });
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {
        // keep the text
      }
      return { status: res.status, body };
    },
  };
}
