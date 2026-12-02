/**
 * The identity shown in mock mode only. Mock mode has no API and so no
 * sign-in: the Console shows this configured identity (`CONSOLE_OPERATOR_ID`,
 * `CONSOLE_OPERATOR_NAME`). With a real API the signed-in User comes from the
 * session (`./session-user.ts`). Server-side only.
 */
import type { Operator } from '@/features/auth/utils/operator';

export const DEFAULT_OPERATOR: Operator = { id: 'operator', name: 'Operator' };

/** The Permissions of the Operator Role (the API's list), for simulating one in mock mode. */
export const OPERATOR_PERMISSIONS = [
  'payments:view',
  'reviews:resolve',
  'pricing:view',
  'webhook-deliveries:view',
  'webhook-deliveries:resend',
];

/** Mock mode only: the cookie that makes the mock identity an Operator (the e2e tests set it). */
export const MOCK_ROLE_COOKIE = 'pb_mock_role';

/** The mock identity as a given Role; any value other than OPERATOR keeps the all-allowed default. */
export function asMockRole(operator: Operator, role: string | undefined): Operator {
  if (role !== 'OPERATOR') return operator;
  return { ...operator, role: 'OPERATOR', organization: 'Mock Organization', permissions: OPERATOR_PERMISSIONS };
}

export function getCurrentOperator(env: Record<string, string | undefined> = process.env): Operator {
  const id = env.CONSOLE_OPERATOR_ID?.trim();
  if (!id) return DEFAULT_OPERATOR;
  return { id, name: env.CONSOLE_OPERATOR_NAME?.trim() || id };
}
