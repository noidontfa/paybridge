import { within } from '@testing-library/react';

/**
 * Testing Library queries inside the Pricing Table preview, whose cards are in
 * a Shadow DOM that it does not enter on its own: given the Preview region,
 * queries inside its shadow root; given an element already in there (a card),
 * queries that element.
 */
export function inPreview(element: Element) {
  const host = [...element.querySelectorAll('*')].find(
    (child) => child.shadowRoot,
  );
  // A ShadowRoot supports everything the queries use.
  return within((host?.shadowRoot ?? element) as unknown as HTMLElement);
}
