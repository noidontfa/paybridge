// The server's configuration comes from its environment and holds no secret.
// The Agent key is not part of it: each agent sends its own with each request.

/** What one agent's calls are made with. */
export interface Config {
  /** The API's base address, without a trailing slash. */
  readonly apiUrl: string;
  /** Secret: sent only to the API, never logged or returned. */
  readonly agentKey: string;
}

export interface ServiceConfig {
  readonly apiUrl: string;
  readonly host: string;
  readonly port: number;
}

export const DEFAULT_PORT = 9997;
/** Reachable from this machine only, unless told otherwise. */
export const DEFAULT_HOST = '127.0.0.1';

/** An Agent key is always a Test key. */
const BEARER_AGENT_KEY = /^Bearer +(pb_test_[A-Za-z0-9_-]+) *$/i;

/** The Agent key of an `Authorization` header, if it carries one. */
export function agentKeyFrom(
  authorization: string | undefined,
): string | undefined {
  return BEARER_AGENT_KEY.exec(authorization ?? '')?.[1];
}

type Env = Record<string, string | undefined>;

// No message here repeats a value: a secret pasted in the wrong variable must
// not reach the logs.
function apiAddress(value: string | undefined): string {
  if (!value) {
    throw new Error("Set PAYBRIDGE_API_URL in the MCP server's environment.");
  }
  const url = URL.canParse(value) ? new URL(value) : null;
  if (
    !url ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'PAYBRIDGE_API_URL must be the address of the PayBridge API, such as http://localhost:9999, with no user name, password, query or fragment.',
    );
  }
  return url.href.replace(/\/+$/, '');
}

function portNumber(value: string | undefined): number {
  if (!value) return DEFAULT_PORT;
  const port = /^\d+$/.test(value) ? Number(value) : NaN;
  if (!(port >= 0 && port <= 65_535)) {
    throw new Error('PORT must be a port number.');
  }
  return port;
}

export function loadConfig(env: Env): ServiceConfig {
  return {
    apiUrl: apiAddress(env.PAYBRIDGE_API_URL?.trim()),
    host: env.MCP_HOST?.trim() || DEFAULT_HOST,
    port: portNumber(env.PORT?.trim()),
  };
}
