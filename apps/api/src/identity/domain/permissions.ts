import type { UserRole } from './entities/user.js';

/** What a User may do. Checks are by Permission, never by Role name. */
export const PERMISSIONS = [
  'payments:view',
  'reviews:resolve',
  'users:manage',
  'api-keys:manage',
  'gateway-connections:manage',
  'organizations:manage',
  'super-admins:manage',
  'pricing:view',
  'pricing:manage',
  'webhook-endpoints:manage',
  'publishable-keys:manage',
  'webhook-deliveries:view',
  'webhook-deliveries:resend',
  'test-gateway:view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const OPERATOR: readonly Permission[] = [
  'payments:view',
  'reviews:resolve',
  'pricing:view',
  'webhook-deliveries:view',
  'webhook-deliveries:resend',
];
const ORGANIZATION_ADMIN: readonly Permission[] = [
  ...OPERATOR,
  'users:manage',
  'api-keys:manage',
  'gateway-connections:manage',
  'pricing:manage',
  'webhook-endpoints:manage',
  'publishable-keys:manage',
];

/** The fixed Role-to-Permission map. Organization Admin is a superset of Operator. */
export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  OPERATOR,
  ORGANIZATION_ADMIN,
  SUPER_ADMIN: [
    ...ORGANIZATION_ADMIN,
    'organizations:manage',
    'super-admins:manage',
  ],
};

/**
 * What an Agent key may do, in Test Mode only (ADR 0013). PayBridge fixes the
 * list and no Organization can change it; adding to it needs a new ADR.
 */
export const AGENT_KEY_PERMISSIONS = [
  'pricing:view',
  'pricing:manage',
  'publishable-keys:manage',
  'webhook-endpoints:manage',
  'payments:view',
  'webhook-deliveries:view',
  // Read-only: the status of the Test Gateway Connection. No Role holds it.
  'test-gateway:view',
] as const satisfies readonly Permission[];
export type AgentPermission = (typeof AGENT_KEY_PERMISSIONS)[number];

export function permissionsOf(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
