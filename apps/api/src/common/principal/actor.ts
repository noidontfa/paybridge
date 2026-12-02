// Who made a change, as every module records it (on its own rows: ADR 0010)
// and shows it back. One shape, one Role type and one label rule for all.

/** The three fixed Roles. Access is decided by Permission, never by Role name. */
export const ROLES = ['SUPER_ADMIN', 'ORGANIZATION_ADMIN', 'OPERATOR'] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return (ROLES as readonly unknown[]).includes(value);
}

/**
 * A Role read back from a module's own audit columns. They only ever hold
 * a Role this code wrote, so anything else is a bug worth failing on.
 */
export function roleOf(value: string): Role {
  if (!isRole(value))
    throw new Error(`Unknown Role "${value}" in an audit record`);
  return value;
}

/** The signed-in User making a change, and the Role they hold now. */
export interface UserActor {
  readonly userId: string;
  readonly role: Role;
  /** Known once a sensitive write re-read the User (ADR 0008); else empty. */
  readonly name: string;
}

/**
 * A change made with an Agent-kind API Key: recorded under the key and the
 * User who created it (ADR 0014), never as that User's own change.
 */
export interface AgentActor {
  readonly agentKey: { readonly id: string; readonly label: string };
  readonly createdBy: UserActor;
}

/** Who made a change: a User, or an Agent key. */
export type Actor = UserActor | AgentActor;

export function isAgentActor(actor: object): actor is AgentActor {
  return 'agentKey' in actor;
}

/** The User accountable for a change: the actor, or its Agent key's creator. */
export function userBehind(actor: Actor): UserActor {
  return isAgentActor(actor) ? actor.createdBy : actor;
}

/**
 * An actor as a module's audit columns hold it: the accountable User's id,
 * Role and name, plus the Agent key's id and label (both null for a User).
 */
export interface ActorRecord {
  readonly userId: string;
  readonly role: Role;
  readonly name: string;
  readonly apiKeyId: string | null;
  readonly apiKeyLabel: string | null;
}

export function recordActor(actor: Actor): ActorRecord {
  const { userId, role, name } = userBehind(actor);
  const key = isAgentActor(actor) ? actor.agentKey : null;
  return {
    userId,
    role,
    name,
    apiKeyId: key?.id ?? null,
    apiKeyLabel: key?.label ?? null,
  };
}

/** The actor a module's own audit columns record. */
export function actorFromRecord(
  record: Omit<ActorRecord, 'role'> & { readonly role: string },
): Actor {
  const { userId, name, apiKeyId, apiKeyLabel } = record;
  const user = { userId, role: roleOf(record.role), name };
  if (apiKeyId === null && apiKeyLabel === null) return user;
  if (apiKeyId === null || apiKeyLabel === null)
    throw new Error('Half an Agent key in an audit record');
  return { agentKey: { id: apiKeyId, label: apiKeyLabel }, createdBy: user };
}

/** How a Super Admin's changes are shown to an Organization: as the platform. */
export const PLATFORM_LABEL = 'Super Admin (PayBridge)';

const platformLabel = (role: string | null) =>
  role === 'SUPER_ADMIN' ? PLATFORM_LABEL : null;

/**
 * The label a writer is shown with: an Agent key with its creator, or the
 * platform for a Super Admin, else none (the User's own name is shown).
 */
export function actorLabel(
  actor: Actor | { readonly role: string | null },
): string | null {
  if (!isAgentActor(actor)) return platformLabel(actor.role);
  const { agentKey, createdBy } = actor;
  const creator = platformLabel(createdBy.role) ?? createdBy.name;
  return `Agent ${agentKey.label} (created by ${creator})`;
}
