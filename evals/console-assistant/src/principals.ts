import type { TurnContext } from '@paybridge/console-assistant';
import type { EvalCase } from './schema.js';

/** Seeded Users (apps/api/seed/seed.ts SEED_USERS); all share SEED_PASSWORD. */
export const SEED_PASSWORD = 'paybridge-dev-password';

const USERS = {
  'default/OPERATOR': { email: 'operator@default.paybridge.dev', name: 'Olu Operator (Default)', organizationName: 'Default Organization' },
  'default/ORGANIZATION_ADMIN': { email: 'admin@default.paybridge.dev', name: 'Dana Admin (Default)', organizationName: 'Default Organization' },
  'acme/OPERATOR': { email: 'operator@acme.paybridge.dev', name: 'Omar Operator (Acme)', organizationName: 'Acme Retail' },
  'acme/ORGANIZATION_ADMIN': { email: 'admin@acme.paybridge.dev', name: 'Ana Admin (Acme)', organizationName: 'Acme Retail' },
} as const;

export function principalUser(p: EvalCase['principal']) {
  return USERS[`${p.organization}/${p.role}`];
}

export function turnContext(c: EvalCase, now: string): TurnContext {
  const user = principalUser(c.principal);
  return {
    userName: user.name,
    role: c.principal.role,
    organizationName: user.organizationName,
    mode: c.principal.mode,
    now,
    timezone: c.timezone,
  };
}
