import { respond } from '../../server/responses';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  return respond(200, 'application/json', '{"status":"ok"}');
}
