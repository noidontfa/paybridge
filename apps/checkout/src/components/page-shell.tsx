'use client';

import { cn } from '@paybridge/ui/cn';
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import type { Language } from '../shared/i18n';
import type { Look } from '../shared/look';

/**
 * A checkout page's surface, in the Pricing Table's language, theme and main
 * colour. The main colour takes the place of the theme's primary colour; the
 * keyboard focus indicator stays the theme's, whose contrast is known.
 */
export function PageShell({
  language,
  look,
  children,
}: {
  language: Language;
  look?: Look | undefined;
  children?: ReactNode;
}) {
  const dark = look?.theme === 'dark';
  // The document too, so that what lies beyond the surface matches it.
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.classList.toggle('dark', dark);
  }, [language, dark]);

  return (
    <div
      lang={language}
      className={cn('min-h-svh bg-background text-foreground', dark && 'dark')}
      style={look?.mainColor ? mainColorStyle(look.mainColor) : undefined}
    >
      <main id="app" aria-live="polite" className="mx-auto max-w-[440px] p-6">
        {children}
      </main>
    </div>
  );
}

/** Text on the main colour is white, whatever the colour. */
function mainColorStyle(color: string): CSSProperties {
  return {
    '--primary': color,
    '--primary-hover': `color-mix(in srgb, ${color} 85%, black)`,
    '--primary-foreground': '#fff',
  } as CSSProperties;
}
