'use client';

import { BeakerIcon } from 'lucide-react';
import { useMode } from '../hooks/use-mode';

/**
 * Shown on every screen in Test Mode, in violet so it is never confused with
 * mock mode's amber banner, so Test Payments are never mistaken for real ones.
 */
export function TestDataBanner() {
  if (useMode() !== 'test') return null;
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-test px-4 py-1.5 text-center text-xs font-medium text-test-foreground"
    >
      <BeakerIcon className="size-3.5 shrink-0" aria-hidden />
      Test data: you are in Test mode. Nothing here moves real money.
    </div>
  );
}
