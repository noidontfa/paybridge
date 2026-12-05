import { serveSdk } from '../../../server/sdk';

export const dynamic = 'force-dynamic';

export function GET(request: Request): Response {
  return serveSdk(new URL(request.url).pathname);
}
