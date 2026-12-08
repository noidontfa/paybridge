'use client';

import { useState } from 'react';
import { Button } from '@paybridge/ui/components/button';
import { Input } from '@paybridge/ui/components/input';
import { API_KEY_LABEL_MAX_LENGTH } from '@/features/api-keys/api';
import { useAgentKeyPermissions } from '@/features/api-keys/hooks/queries';
import { describeAgentPermission } from '@/features/api-keys/utils/agent-permissions';

/**
 * The creation screen of an Agent key (ADR 0013): the fixed Permissions,
 * read-only, and a label. There is no Mode to choose: it is always Test.
 */
export function AgentKeyForm({
  pending,
  error,
  onCreate,
  onCancel,
}: {
  pending: boolean;
  error: Error | null;
  onCreate: (label: string) => void;
  onCancel: () => void;
}) {
  const permissions = useAgentKeyPermissions();
  const [label, setLabel] = useState('');
  // Nobody creates a key without seeing what it may do.
  const ready = permissions.data !== undefined && label.trim() !== '';

  return (
    <form
      aria-label="Create Agent key"
      className="flex max-w-2xl flex-col gap-3 rounded-xl border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onCreate(label.trim());
      }}
    >
      <p className="text-sm">
        An Agent key lets a tool such as an AI coding assistant set up Test Mode. It acts in Test Mode only and stops working 90 days
        after you create it.
      </p>
      <div className="flex flex-col gap-2 text-sm">
        <p className="font-medium">Its Permissions (fixed by PayBridge, you cannot change them)</p>
        {permissions.error ? (
          <p role="alert" className="text-destructive">
            {permissions.error.message}
          </p>
        ) : !permissions.data ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : (
          <ul aria-label="Agent key Permissions" className="list-disc pl-5">
            {permissions.data.permissions.map((permission) => {
              const description = describeAgentPermission(permission);
              return (
                <li key={permission}>
                  {description && <>{description} </>}
                  <code className="font-mono text-xs text-muted-foreground">{permission}</code>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-muted-foreground">
          It cannot reach Live Mode, API Keys, Users, Gateway Connections&apos; credentials or Organization settings.
        </p>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Agent key label
        <Input
          value={label}
          maxLength={API_KEY_LABEL_MAX_LENGTH}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Cursor on my laptop"
          className="w-64"
        />
      </label>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || !ready}>
          Create Agent key
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </form>
  );
}
