'use client';

/** The Mode the Console shows, which `<ModeProvider>` puts in context. */
import { createContext, useContext } from 'react';
import { API_DEFAULT_MODE, type Mode } from '../utils/mode';

export const ModeContext = createContext<Mode>(API_DEFAULT_MODE);

export function useMode(): Mode {
  return useContext(ModeContext);
}
