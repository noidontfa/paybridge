'use client';

import { useState } from 'react';
import { Button } from '@paybridge/ui/components/button';
import type { CreatedApiKey } from '@/features/api-keys/api';
import { AgentKeyForm } from '@/features/api-keys/components/agent-key-form';
import { useCreateApiKey } from '@/features/api-keys/hooks/queries';
import { useMode } from '@/features/mode/hooks/use-mode';

/** The way into creating an Agent key, which exists in Test Mode only. */
export function AgentKeysSection({ onCreated }: { onCreated: (key: CreatedApiKey) => void }) {
  const mode = useMode();
  const create = useCreateApiKey();
  const [open, setOpen] = useState(false);

  if (mode !== 'test') {
    return <p className="text-sm text-muted-foreground">Agent keys work in Test Mode only. Switch to Test Mode to create one.</p>;
  }
  if (!open) {
    return (
      <div>
        <Button
          variant="outline"
          onClick={() => {
            create.reset();
            setOpen(true);
          }}
        >
          Create Agent key
        </Button>
      </div>
    );
  }
  return (
    <AgentKeyForm
      pending={create.isPending}
      error={create.error}
      onCancel={() => setOpen(false)}
      onCreate={(label) =>
        create.mutate(
          { label, kind: 'AGENT' },
          {
            onSuccess: (key) => {
              setOpen(false);
              onCreated(key);
            },
          },
        )
      }
    />
  );
}
