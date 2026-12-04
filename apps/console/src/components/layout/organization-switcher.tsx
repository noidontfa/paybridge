'use client';

import { useId } from 'react';
import { OptionSelect } from '@/components/shared/option-select';
import { useCan } from '@/features/auth/hooks/use-operator';
import { useOrganizationList } from '@/features/platform/hooks/organizations';

/** Must match the BFF's `ORGANIZATION_COOKIE`: it forwards the choice to the API. */
const COOKIE = 'pb_org';
const ALL = 'all';

function readChoice(): string {
  const match = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : ALL;
}

/**
 * A Super Admin works in one Organization at a time, or reads across all of
 * them. Writes need one chosen Organization; the API refuses them otherwise.
 * Shown only with the Permission to manage Organizations.
 */
export function OrganizationSwitcher() {
  const id = useId();
  // Only whoever may manage Organizations works across them.
  const canSwitch = useCan('organizations:manage');
  const { data } = useOrganizationList(canSwitch);
  if (!canSwitch) return null;
  const choice = typeof document === 'undefined' ? ALL : readChoice();
  return (
    <div className="flex flex-col gap-1 px-2 text-xs text-sidebar-foreground/70">
      <label htmlFor={id}>Organization</label>
      <OptionSelect
        id={id}
        className="w-full border-sidebar-border bg-sidebar text-sidebar-foreground dark:bg-sidebar"
        value={choice}
        options={[{ value: ALL, label: 'All Organizations' }, ...(data?.items ?? []).map((o) => ({ value: o.id, label: o.name }))]}
        onChange={(organizationId) => {
          document.cookie = `${COOKIE}=${encodeURIComponent(organizationId)}; path=/; max-age=31536000; samesite=lax`;
          // Every screen reads through the chosen Organization: start afresh.
          window.location.reload();
        }}
      />
    </div>
  );
}
