'use client';

import { cn } from '@paybridge/ui/cn';
import { useMode } from '../hooks/use-mode';
import { MODE_COOKIE, type Mode } from '../utils/mode';

/** A year: the Mode is a preference, like the Organization switcher's choice. */
const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/**
 * Switches the whole Console between Live and Test. Like the Organization
 * switcher: the choice goes in a cookie that the BFF forwards to the API, and
 * the page reloads so every screen reads the chosen Mode afresh. Shown to
 * every User: a Mode is not a privilege.
 */
export function ModeToggle() {
  const mode = useMode();
  const isTest = mode === 'test';
  const choose = (next: Mode) => {
    document.cookie = `${MODE_COOKIE}=${next}; path=/; max-age=${MAX_AGE_SECONDS}; samesite=lax`;
    window.location.reload();
  };
  return (
    <label className="flex min-h-control cursor-pointer items-center gap-2 text-sm font-medium">
      <span className={cn(isTest ? 'text-test' : 'text-muted-foreground')}>Test mode</span>
      <button
        type="button"
        role="switch"
        aria-checked={isTest}
        aria-label="Test mode"
        onClick={() => choose(isTest ? 'live' : 'test')}
        className={cn(
          'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border px-0.5 transition-colors',
          isTest ? 'border-test bg-test' : 'border-input bg-input',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'pointer-events-none block size-5 rounded-full bg-background shadow-sm transition-transform',
            isTest ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
    </label>
  );
}
