import Link from 'next/link';
import { CopyButton } from '@/components/shared/copy-button';
import { MCP_REPOSITORY_PLACEHOLDER, mcpBuildCommand, mcpConfig } from '@/features/api-keys/utils/mcp-config';

function Block({ label, value }: { label: string; value: string }) {
  return (
    <div className="relative rounded-lg border bg-muted/40">
      <div className="absolute top-1 right-1">
        <CopyButton value={value} label={label} />
      </div>
      <pre aria-label={label} className="overflow-x-auto p-3 pr-10 font-mono text-xs">
        {value}
      </pre>
    </div>
  );
}

/** Shown with a new Agent key, while its full value is still at hand. */
export function AgentMcpConfig({ agentKey }: { agentKey: string }) {
  return (
    <div className="mt-4 flex max-w-3xl flex-col gap-2 text-sm">
      <p className="font-medium">Connect your agent with MCP</p>
      <p>In your copy of the PayBridge repository, build the MCP server:</p>
      <Block label="MCP server build commands" value={mcpBuildCommand} />
      <p>
        Then add this to your agent&apos;s MCP configuration (for Cursor, <span className="font-mono">~/.cursor/mcp.json</span>),
        replacing <span className="font-mono">{MCP_REPOSITORY_PLACEHOLDER}</span> with where that copy is. It holds the key, so keep it
        out of source control. The{' '}
        <Link href="/docs/quickstart" className="underline">
          Quickstart
        </Link>{' '}
        shows each step.
      </p>
      <Block label="MCP configuration" value={mcpConfig(agentKey)} />
    </div>
  );
}
