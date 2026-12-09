import { getEnvironment } from '@/lib/environment';
import { forwardRealtimeTicket } from '@/server/realtime-ticket';

// A narrower BFF route than the catch-all: it returns only the ticket (ADR 0018).
export const dynamic = 'force-dynamic';

export function POST(request: Request): Promise<Response> {
  const { apiBaseUrl, mockMode } = getEnvironment();
  return forwardRealtimeTicket(request, { baseUrl: apiBaseUrl, authenticate: !mockMode });
}
