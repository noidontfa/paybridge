import type { StartRealtimeClient } from '@paybridge/realtime/client';

/**
 * Mock mode's realtime client: it opens no socket and asks for no ticket, and
 * no update ever arrives. The mocked screens keep up by polling.
 */
export const startMockRealtimeClient: StartRealtimeClient = () => ({ stop: () => {} });
