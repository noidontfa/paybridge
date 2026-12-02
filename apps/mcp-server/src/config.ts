// The server's whole configuration: the Agent key and the API address, from the
// environment variables an MCP host passes. No message here repeats a value,
// since either variable may hold the secret (a value pasted in the wrong one).

export interface Config {
  /** The API's base address, without a trailing slash. */
  readonly apiUrl: string;
  /** Secret: sent only to the API, never logged or returned. */
  readonly agentKey: string;
}

/** An Agent key is always a Test key. */
const AGENT_KEY = /^pb_test_[A-Za-z0-9_-]+$/;

function required(
  env: Record<string, string | undefined>,
  name: string,
): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Set ${name} in the MCP server's environment.`);
  return value;
}

function apiAddress(value: string): string {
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

export function loadConfig(env: Record<string, string | undefined>): Config {
  const agentKey = required(env, 'PAYBRIDGE_AGENT_KEY');
  if (!AGENT_KEY.test(agentKey)) {
    throw new Error(
      'PAYBRIDGE_AGENT_KEY is not an Agent key: it starts with pb_test_ and has no spaces. An Organization Admin creates one in the Console, in Test Mode, under Settings, API Keys.',
    );
  }
  return { agentKey, apiUrl: apiAddress(required(env, 'PAYBRIDGE_API_URL')) };
}
