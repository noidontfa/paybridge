'use client';

import { panelClass } from '@/components/shared/panel';
import { Button } from '@paybridge/ui/components/button';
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
    <section aria-label="Copy to Live" className={`${panelClass} flex max-w-2xl flex-col gap-3`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-48 flex-1">
          <h2 className="text-base font-semibold">Go Live</h2>
          <p className="text-sm text-muted-foreground">
            Creates a new Live {what} from this one. {note} Later changes to either never reach the other.
          </p>
        </div>
        <Button variant="outline" disabled={pending} onClick={onCopy}>
          Copy to Live
        </Button>
      </div>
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
