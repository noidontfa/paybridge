'use client';

import { useCallback, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Draws its children inside a Shadow DOM of their own, which the Console's
 * styles do not enter. A server render leaves it empty; the children appear in
 * the browser.
 */
export function InShadowRoot({ children }: { children: ReactNode }) {
  const [shadow, setShadow] = useState<ShadowRoot | null>(null);
  const attach = useCallback((host: HTMLDivElement | null) => {
    if (host) setShadow(host.shadowRoot ?? host.attachShadow({ mode: 'open' }));
  }, []);
  return <div ref={attach}>{shadow && createPortal(children, shadow)}</div>;
}
