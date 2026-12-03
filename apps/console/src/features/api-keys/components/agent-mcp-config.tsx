import Link from 'next/link';
import { CopyButton } from '@/components/shared/copy-button';
import { claudeCodeCommand, mcpConfig } from '@/features/api-keys/utils/mcp-config';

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
      <p>
        Add this to your agent&apos;s MCP configuration (for Cursor, <span className="font-mono">~/.cursor/mcp.json</span>). There is
        nothing to install or build.
      </p>
      <Block label="MCP configuration" value={mcpConfig(agentKey)} />
      <p>Or, for Claude Code, run:</p>
      <Block label="Claude Code command" value={claudeCodeCommand(agentKey)} />
      <p>
        Both hold the key, so keep them out of source control.{' '}
        <Link href="/docs/ai-agents" className="underline">
          Set up the MCP server
        </Link>{' '}
        explains each step.
      </p>
    </div>
  );
}
