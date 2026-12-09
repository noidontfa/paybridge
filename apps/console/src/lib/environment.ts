import 'server-only';
import { isMockModeEnabled } from '@/mocks/mode';
import pkg from '../../package.json';

export interface ConsoleEnvironment {
  apiBaseUrl: string;
  mockMode: boolean;
  version: string;
  /** The realtime app as browsers reach it; empty: no realtime, only polling. */
  realtimeUrl: string;
}

export const DEFAULT_API_BASE_URL = 'http://localhost:3000';

/**
 * Server-side configuration shown in Settings. Never import this from client
 * code: the API base URL must not reach the browser bundle (ADR 0004).
 */
export function getEnvironment(env: Record<string, string | undefined> = process.env): ConsoleEnvironment {
  return {
    apiBaseUrl: env.CONSOLE_API_BASE_URL || DEFAULT_API_BASE_URL,
    mockMode: isMockModeEnabled(env),
    version: pkg.version,
    realtimeUrl: env.CONSOLE_REALTIME_URL || '',
  };
}
