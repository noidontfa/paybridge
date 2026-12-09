const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The Organization the Console shows, as far as its realtime socket cares. A
 * User only ever sees their own. A Super Admin sees the one the switcher's
 * cookie names; on "all" there is no single one, and no ticket to be had.
 */
export function viewedOrganization(role: string | undefined, chosen: string | undefined): string | null {
  if (role !== 'SUPER_ADMIN') return 'own';
  return chosen && UUID.test(chosen) ? chosen : null;
}
