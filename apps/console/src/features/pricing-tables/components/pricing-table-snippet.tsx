'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { OptionSelect } from '@/components/shared/option-select';
import { CopyButton } from '@/components/shared/copy-button';
import { ErrorState } from '@/components/shared/data-states';
import { panelClass } from '@/components/shared/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { buildSnippet, SNIPPET_OPTIONAL_ATTRIBUTES } from '@/features/pricing-tables/utils/checkout-snippet';
import { useCan } from '@/features/auth/hooks/use-operator';
import { usePublishableKeys } from '@/features/publishable-keys/hooks/queries';

export const PUBLISHABLE_KEYS_MANAGE = 'publishable-keys:manage';

function KeyPicker({ pricingTableId }: { pricingTableId: string }) {
  const { data, error, isPending, refetch } = usePublishableKeys();
  const id = useId();
  const [chosen, setChosen] = useState<string | null>(null);

  if (isPending && !error) return <Skeleton role="status" aria-label="Loading Publishable Keys" className="h-16 rounded-lg" />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;

  const keys = data.items.filter((k) => !k.revokedAt);
  if (keys.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No Publishable Key yet.{' '}
        <Link href="/settings/publishable-keys" className="underline underline-offset-4">
          Create one
        </Link>{' '}
        for the websites that will show this Pricing Table.
      </p>
    );
  }
  const key = keys.find((k) => k.id === chosen) ?? keys[0]!;
  const snippet = buildSnippet({ publishableKey: key.key, pricingTableId });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5 text-sm">
        <label htmlFor={id} className="font-medium">
          Publishable Key
        </label>
        <OptionSelect
          id={id}
          className="w-full"
          value={key.id}
          options={keys.map((k) => ({ value: k.id, label: `${k.label} (${k.allowedOrigins.join(', ')})` }))}
          onChange={setChosen}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Works only on {key.allowedOrigins.join(', ')}. Add a website to the key&apos;s allowed origins to use it elsewhere.
      </p>
      <div className="overflow-hidden rounded-lg border bg-muted">
        <div className="flex items-center justify-between gap-2 border-b py-1 pr-1 pl-3">
          <span className="text-xs font-medium">Snippet</span>
          <CopyButton value={snippet} label="snippet" />
        </div>
        <pre aria-label="Snippet" className="overflow-x-auto p-3 text-xs">
          <code>{snippet}</code>
        </pre>
      </div>
    </div>
  );
}

/**
 * The script tag that embeds this Pricing Table, for a chosen Publishable Key,
 * with the optional attributes explained next to it. Listing keys needs
 * `publishable-keys:manage`.
 */
export function PricingTableSnippet({ pricingTableId }: { pricingTableId: string }) {
  const canListKeys = useCan(PUBLISHABLE_KEYS_MANAGE);
  return (
    <section aria-label="Embed" className={`${panelClass} flex min-w-0 flex-col gap-4`}>
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">Embed on your website</h2>
        <p className="text-sm text-muted-foreground">
          Paste this where the price cards should appear. Changes to this Pricing Table and its Pricing Plans show on every page
          that embeds it.
        </p>
      </div>
      {canListKeys ? (
        <KeyPicker pricingTableId={pricingTableId} />
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          An Organization Admin can copy the snippet with a Publishable Key.
        </p>
      )}
      <div className="flex flex-col gap-2 border-t pt-4">
        <h3 className="text-sm font-medium">Optional attributes</h3>
        <dl aria-label="Optional attributes" className="flex flex-col gap-3 text-sm">
          {SNIPPET_OPTIONAL_ATTRIBUTES.map((a) => (
            <div key={a.name} className="flex flex-col items-start gap-1">
              <dt>
                <code className="rounded-md bg-muted px-1.5 py-0.5 text-xs">{a.name}</code>
              </dt>
              <dd className="text-muted-foreground">{a.description}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
