'use client';

import { startRealtimeClient, type StartRealtimeClient } from '@paybridge/realtime/client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { Mode } from '@/features/mode/utils/mode';
import { fetchRealtimeTicket } from '../api';
import { queryKeysFor } from '../utils/live-views';
import { startMockRealtimeClient } from '../utils/mock-client';
import { createRefresher } from '../utils/refresh';

export interface RealtimeUpdatesProps {
  /** The realtime app, as the browser reaches it. Empty: only polling. */
  url: string;
  /** The Mode and Organization on screen. A change means a new socket and ticket. */
  mode: Mode;
  /** Null: no single Organization is on screen, so there is no ticket to be had. */
  organization: string | null;
  /** Mock mode has no realtime app: a fake client stands in, whatever `url` says. */
  mock?: boolean;
  /** Replaced in tests. */
  start?: StartRealtimeClient;
}

/**
 * The Console's one realtime client (ADR 0017): it reads the queries a Realtime
 * Update names again, and everything shown after a reconnect. Renders nothing;
 * live views poll slowly by themselves (`../utils/polling.ts`).
 */
export function RealtimeUpdates({ url, mode, organization, mock = false, start }: RealtimeUpdatesProps) {
  const client = useQueryClient();

  useEffect(() => {
    if (organization === null || (!mock && !url)) return;
    const startClient = start ?? (mock ? startMockRealtimeClient : startRealtimeClient);
    const refresh = createRefresher(client);
    const realtime = startClient({
      url,
      fetchTicket: fetchRealtimeTicket,
      onUpdate: (update) => queryKeysFor(update).forEach(refresh),
      onReconnected: () => void client.invalidateQueries(),
      onConnectionChange: () => {},
    });
    return () => realtime.stop();
  }, [client, url, mode, organization, mock, start]);

  return null;
}
