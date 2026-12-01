/**
 * What another module sets up for every new Organization, after Identity has
 * created it: Payment Core connects its Test Gateway (ADR 0012). Provided
 * outside Identity; absent, nothing more is set up. It must be idempotent.
 */
export abstract class OrganizationProvisioner {
  abstract provision(organizationId: string): Promise<void>;
}
