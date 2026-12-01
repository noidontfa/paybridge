'use client';

import { cn } from '@/utils/cn';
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
    <label className="flex items-center gap-2 text-sm font-medium">
      <span className={cn(isTest ? 'text-violet-700 dark:text-violet-300' : 'text-muted-foreground')}>Test mode</span>
      <button
        type="button"
        role="switch"
        aria-checked={isTest}
        aria-label="Test mode"
        onClick={() => choose(isTest ? 'live' : 'test')}
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          isTest ? 'bg-violet-600' : 'bg-input',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'pointer-events-none block size-4 rounded-full bg-background shadow-sm transition-transform',
            isTest ? 'translate-x-4' : 'translate-x-0',
          )}
        />
      </button>
    </label>
  );
}
