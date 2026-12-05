// The part of a Pricing Table's look that its pages take on: the theme and the
// main colour. (Its language travels beside it.)

export interface Look {
  readonly theme?: 'light' | 'dark';
  /** `#rrggbb`. */
  readonly mainColor?: string;
}

/** The look in what was read from a URL or the API: only what is a theme or a colour. */
export function lookOf(theme: string | null | undefined, mainColor: string | null | undefined): Look {
  return {
    ...(theme === 'light' || theme === 'dark' ? { theme } : {}),
    ...(mainColor && /^#[0-9a-fA-F]{6}$/.test(mainColor) ? { mainColor } : {}),
  };
}
