// The part of a Pricing Table's look that everything drawn for it takes on: the
// theme and the main colour. Apart from the component, so that pages can share
// the rules without taking it.

export interface Look {
  readonly theme?: 'light' | 'dark';
  /** `#rrggbb`. */
  readonly mainColor?: string;
}

export function isMainColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

/**
 * The theme's values a main colour replaces: it takes the primary's place, and
 * text on it is white. Anything but a main colour replaces nothing.
 */
export function mainColorTokens(
  value: string,
): Record<string, string> | undefined {
  return isMainColor(value)
    ? { '--primary': value, '--primary-foreground': '#fff' }
    : undefined;
}

/** The class of the element in a Shadow DOM under which the theme's values apply. */
export function shadowRootClass(theme: Look['theme']): string {
  return theme === 'dark' ? 'pb-root dark' : 'pb-root';
}
