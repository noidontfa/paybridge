/**
 * The Mode a User starts in before they have used the Mode toggle (spec:
 * Console and BFF). An Organization with no Live Payments yet opens in Test,
 * where nothing can do harm; one with Live Payments opens in Live. A Super
 * Admin always opens in Live. When the API cannot tell, Live: it is what the
 * API itself assumes without a Mode header.
 */
import { API_DEFAULT_MODE, MODE_HEADER, type Mode } from '@/features/mode/utils/mode';
import { apiMe, type FetchLike } from './auth-api';

export async function defaultMode(baseUrl: string, accessToken: string, fetchImpl: FetchLike = fetch): Promise<Mode> {
  const user = await apiMe(baseUrl, accessToken, fetchImpl);
  if (!user || user.role === 'SUPER_ADMIN') return API_DEFAULT_MODE;
  try {
    const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/internal/payments?limit=1`, {
      headers: { authorization: `Bearer ${accessToken}`, [MODE_HEADER]: 'live' },
      cache: 'no-store',
    });
    if (!response.ok) return API_DEFAULT_MODE;
    const page = (await response.json()) as { items?: unknown[] };
    return Array.isArray(page.items) && page.items.length === 0 ? 'test' : 'live';
  } catch {
    return API_DEFAULT_MODE;
  }
}
