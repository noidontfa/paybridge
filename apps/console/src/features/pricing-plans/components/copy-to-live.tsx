'use client';

import { Button } from '@/components/ui/button';
import { useMode } from '@/features/mode/hooks/use-mode';

interface CopyToLiveProps {
  /** "Pricing Plan" or "Pricing Table". */
  readonly what: string;
  /** What else the copy brings along, shown under the button. */
  readonly note: string;
  readonly pending: boolean;
  readonly copied: boolean;
  /** Said after "Copied to Live", e.g. the new record's id. */
  readonly copiedNote?: string;
  readonly error: unknown;
  readonly onCopy: () => void;
}

/**
 * "Copy to Live" (ADR 0011), on a Test Pricing Plan or Pricing Table: it
 * creates a new Live record that later changes to either never reach. Shown in
 * Test Mode only; the caller shows it only to those who may manage pricing.
 */
export function CopyToLive({ what, note, pending, copied, copiedNote, error, onCopy }: CopyToLiveProps) {
  const mode = useMode();
  if (mode !== 'test') return null;
  return (
    <section aria-label="Copy to Live" className="flex max-w-2xl flex-col gap-2 rounded-xl border p-4">
      <div>
        <Button variant="outline" disabled={pending} onClick={onCopy}>
          Copy to Live
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Creates a new Live {what} from this one. {note} Later changes to either never reach the other.
      </p>
      {copied && (
        <p role="status" className="text-sm">
          Copied to Live. Switch to Live Mode to see it.{copiedNote ? ` ${copiedNote}` : ''}
        </p>
      )}
      {Boolean(error) && (
        <p role="alert" className="text-sm text-destructive">
          {error instanceof Error ? error.message : 'Something went wrong'}
        </p>
      )}
    </section>
  );
}
