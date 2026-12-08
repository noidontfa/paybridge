// The look a checkout page takes from a Pricing Table: its theme and main
// colour, as the price cards define them. (Its language travels beside it.)

import { isMainColor, type Look } from '@paybridge/price-card/look';

export type { Look } from '@paybridge/price-card/look';

/** The look in what was read from a URL or the API: only what is a theme or a colour. */
export function lookOf(
  theme: string | null | undefined,
  mainColor: string | null | undefined,
): Look {
  return {
    ...(theme === 'light' || theme === 'dark' ? { theme } : {}),
    ...(mainColor && isMainColor(mainColor) ? { mainColor } : {}),
  };
}
