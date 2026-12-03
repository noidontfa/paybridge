import { actorFromRecord, recordActor, type Actor } from './actor.js';

// How a row's audit columns hold an actor (ADRs 0010 and 0014): the same five
// columns under `createdBy` or `updatedBy`, in every module that keeps them.
// It names columns only; each module's repository still does its own queries.

export type ActorPrefix = 'createdBy' | 'updatedBy';

type Required = 'UserId' | 'Role' | 'Name';
type KeyOnly = 'ApiKeyId' | 'ApiKeyLabel';

/** The columns where a writer is always recorded. */
export type ActorColumns<P extends ActorPrefix> = Record<
  `${P}${Required}`,
  string
> &
  Record<`${P}${KeyOnly}`, string | null>;

/** The columns where a row may have no writer (a seeded or older row). */
export type WriterColumns<P extends ActorPrefix> = Record<
  `${P}${Required | KeyOnly}`,
  string | null
>;

export function actorColumns<P extends ActorPrefix>(
  prefix: P,
  actor: Actor,
): ActorColumns<P>;
export function actorColumns<P extends ActorPrefix>(
  prefix: P,
  actor: Actor | null,
): WriterColumns<P>;
export function actorColumns(prefix: ActorPrefix, actor: Actor | null) {
  const record = actor && recordActor(actor);
  return {
    [`${prefix}UserId`]: record?.userId ?? null,
    [`${prefix}Role`]: record?.role ?? null,
    [`${prefix}Name`]: record?.name ?? null,
    [`${prefix}ApiKeyId`]: record?.apiKeyId ?? null,
    [`${prefix}ApiKeyLabel`]: record?.apiKeyLabel ?? null,
  };
}

/** The writer a row records, or null where it records none. */
export function writerFromColumns<P extends ActorPrefix>(
  prefix: P,
  row: WriterColumns<P>,
): Actor | null {
  const columns = row as Record<string, string | null>;
  const userId = columns[`${prefix}UserId`];
  const role = columns[`${prefix}Role`];
  if (!userId || !role) return null;
  return actorFromRecord({
    userId,
    role,
    name: columns[`${prefix}Name`] ?? '',
    apiKeyId: columns[`${prefix}ApiKeyId`] ?? null,
    apiKeyLabel: columns[`${prefix}ApiKeyLabel`] ?? null,
  });
}

/** The actor of a row that always records one. */
export function actorFromColumns<P extends ActorPrefix>(
  prefix: P,
  row: ActorColumns<P>,
): Actor {
  const columns = row as Record<string, string | null>;
  return actorFromRecord({
    userId: columns[`${prefix}UserId`]!,
    role: columns[`${prefix}Role`]!,
    name: columns[`${prefix}Name`]!,
    apiKeyId: columns[`${prefix}ApiKeyId`] ?? null,
    apiKeyLabel: columns[`${prefix}ApiKeyLabel`] ?? null,
  });
}
