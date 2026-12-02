/**
 * What each Permission of an Agent key lets an agent do, in Test Mode. The list
 * itself comes from the API; a Permission without a line here shows its name.
 */
const DESCRIPTIONS: Record<string, string> = {
  'pricing:view': 'See Pricing Plans and Pricing Tables',
  'pricing:manage': 'Create and change Pricing Plans and Pricing Tables',
  'publishable-keys:manage': 'Create and revoke Publishable Keys',
  'webhook-endpoints:manage': 'Create and delete Webhook Endpoints',
  'payments:view': 'See Payments, Refunds and Reviews (it cannot resolve a Review)',
  'webhook-deliveries:view': 'See Webhook deliveries',
  'test-gateway:view': 'See the setup checklist, with the status of the Test Gateway Connection (it cannot change it)',
};

export function describeAgentPermission(permission: string): string | null {
  return DESCRIPTIONS[permission] ?? null;
}
