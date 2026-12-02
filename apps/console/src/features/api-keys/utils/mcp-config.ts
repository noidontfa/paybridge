/**
 * How a developer connects an AI agent to PayBridge: the MCP server of
 * `apps/mcp-server`, run from their copy of the repository (it is published to
 * no registry). The variable names are the server's (`src/config.ts` there).
 */
import { apiBase, PUBLIC_API_URL } from '@/features/docs/utils/api-guide';

/** Stands for where the developer's copy of the repository is, which the Console cannot know. */
export const MCP_REPOSITORY_PLACEHOLDER = '/path/to/paybridge';

/** Run once in the repository, and again after updating it. */
export const mcpBuildCommand = 'pnpm install\npnpm --filter @paybridge/mcp-server build';

/** The `mcpServers` JSON that MCP hosts such as Cursor and Claude Code read. */
export function mcpConfig(agentKey: string, apiUrl: string | undefined = PUBLIC_API_URL): string {
  return JSON.stringify(
    {
      mcpServers: {
        paybridge: {
          command: 'node',
          args: [`${MCP_REPOSITORY_PLACEHOLDER}/apps/mcp-server/dist/main.js`],
          env: { PAYBRIDGE_API_URL: apiBase(apiUrl), PAYBRIDGE_AGENT_KEY: agentKey },
        },
      },
    },
    null,
    2,
  );
}
