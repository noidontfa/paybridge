/**
 * How a developer connects an AI agent to PayBridge: PayBridge runs the MCP
 * server (`apps/mcp-server`) as a service, so an agent needs only its address
 * and an Agent key. The address is `NEXT_PUBLIC_PAYBRIDGE_MCP_URL`.
 */

/** The MCP server's public address, as configured for this Console build; empty when not set. */
export const PUBLIC_MCP_URL = process.env.NEXT_PUBLIC_PAYBRIDGE_MCP_URL;

const PLACEHOLDER_MCP = 'https://YOUR_PAYBRIDGE_MCP/mcp';

/** The MCP address to show: the configured one, else a placeholder. */
export function mcpUrl(url: string | undefined = PUBLIC_MCP_URL): string {
  return url?.trim().replace(/\/+$/, '') || PLACEHOLDER_MCP;
}

/** The `mcpServers` JSON for a server reached by URL, as in Cursor's `mcp.json`. */
export function mcpConfig(agentKey: string, url: string | undefined = PUBLIC_MCP_URL): string {
  return JSON.stringify({ mcpServers: { paybridge: { url: mcpUrl(url), headers: { Authorization: `Bearer ${agentKey}` } } } }, null, 2);
}

/** The same connection, added to Claude Code from a terminal. */
export function claudeCodeCommand(agentKey: string, url: string | undefined = PUBLIC_MCP_URL): string {
  return `claude mcp add --transport http paybridge ${mcpUrl(url)} \\\n  --header "Authorization: Bearer ${agentKey}"`;
}
