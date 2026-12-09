import { z } from 'zod';
import { INTERNAL, request } from '@/services/client';

const ticketSchema = z.object({ ticket: z.string().min(1) });

/**
 * A new single-use connection ticket for the Organization and Mode on screen
 * (the BFF reads both from their cookies). Never cached: one opens one socket.
 */
export async function fetchRealtimeTicket(): Promise<string> {
  return (await request(`${INTERNAL}/realtime/ticket`, ticketSchema, { method: 'POST' })).ticket;
}
