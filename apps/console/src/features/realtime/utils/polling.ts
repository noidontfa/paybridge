/**
 * The `refetchInterval` of every live view's queries: the safety net for a lost
 * Realtime Update or a blocked WebSocket (ADR 0017). The same whether the
 * socket is connected, disconnected or not configured, so a change always shows
 * within about this long. Do not remove it as redundant.
 */
export const LIVE_REFETCH_INTERVAL_MS = 30_000;
