/** Sample data helpers shared by the docs screenshot lists. Sample data and placeholders only. */
import type { Page } from '@playwright/test';

/** POSTs to the Console's BFF (mock mode) and returns the parsed answer; throws on a non-2xx. */
export async function post<T>(page: Page, path: string, data: unknown): Promise<T> {
  const response = await page.request.post(`/api/bff/internal/${path}`, { data });
  if (!response.ok()) throw new Error(`POST ${path} failed: ${response.status()}`);
  return (await response.json()) as T;
}

/** The body for creating a sample Pricing Plan. */
export const planInput = (
  name: string,
  amount: string,
  description: string,
  features = [
    { text: '1 project', included: true },
    { text: 'Email support', included: true },
  ],
) => ({
  name,
  description,
  features,
  amount,
  allowedGatewayIds: [],
  successUrl: null,
  cancelUrl: null,
  expiryMinutes: 30,
});
