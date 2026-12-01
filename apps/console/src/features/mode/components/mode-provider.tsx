'use client';

import { ModeContext } from '../hooks/use-mode';
import type { Mode } from '../utils/mode';

/** The root layout reads the Mode cookie on the server and hands it down here. */
export function ModeProvider({ mode, children }: { mode: Mode; children: React.ReactNode }) {
  return <ModeContext.Provider value={mode}>{children}</ModeContext.Provider>;
}
