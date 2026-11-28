/**
 * Live or Test (ADR 0011): which of an Organization's two data sets the Console
 * shows. Not to be confused with mock mode (`@/mocks/mode`), which swaps the
 * whole API for seeded sample data.
 *
 * The choice lives in a cookie the BFF forwards to the API as the `X-Mode`
 * header. It is not a secret and not a privilege: the API honours it for
 * every User.
 */
export const MODES = ['live', 'test'] as const;
export type Mode = (typeof MODES)[number];

/** The toggle writes it; the BFF, the page proxy and the root layout read it. */
export const MODE_COOKIE = 'pb_mode';

/** The header the BFF sends the Mode in. */
export const MODE_HEADER = 'x-mode';

/** What the API assumes without a Mode header. */
export const API_DEFAULT_MODE: Mode = 'live';

/** A Mode cookie's value, or undefined for anything else. */
export function parseMode(value: string | null | undefined): Mode | undefined {
  return (MODES as readonly string[]).includes(value ?? '') ? (value as Mode) : undefined;
}
