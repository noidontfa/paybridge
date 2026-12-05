'use client';

import Link from 'next/link';
import { ErrorState, NotFoundState } from '@/components/shared/data-states';
import { panelClass } from '@/components/shared/panel';
import { Details, ViewPanel } from '@/components/shared/view-panel';
import { Badge } from '@paybridge/ui/components/badge';
import { buttonVariants } from '@paybridge/ui/components/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/auth/hooks/use-operator';
import { usePricingPlans } from '@/features/pricing-plans/hooks/queries';
import { PRICING_MANAGE } from '@/features/pricing-plans/components/pricing-plans-screen';
import { usePricingTable } from '@/features/pricing-tables/hooks/queries';
import { ApiError } from '@/services/errors';
import { formatMoney } from '@/utils/format';
import { PricingTablePreview } from './pricing-table-preview';
import { PricingTableSnippet } from './pricing-table-snippet';
import { LANGUAGE_NAMES, tableEditorLabel, THEME_NAMES } from './pricing-tables-screen';

/** One Pricing Table, read-only: its settings, preview and snippet. Those who may manage pricing get "Edit". */
export function PricingTableViewScreen({ id }: { id: string }) {
  const canManage = useCan(PRICING_MANAGE);
  const { data, error, isPending, refetch } = usePricingTable(id);
  const plans = usePricingPlans();

  if ((isPending && !error) || (plans.isPending && !plans.error)) {
    return <Skeleton role="status" aria-label="Loading Pricing Table" className="mx-4 h-64 rounded-xl" />;
  }
  if (error) {
    if (error instanceof ApiError && error.isNotFound) {
      return (
        <div className="px-4">
          <NotFoundState title="Pricing Table not found" description="It may have been deleted, or it belongs to another Organization." />
        </div>
      );
    }
    return <ErrorState error={error} onRetry={() => void refetch()} />;
  }
  if (plans.error) return <ErrorState error={plans.error} onRetry={() => void plans.refetch()} />;

  const chosen = data.planIds.flatMap((planId) => plans.data?.items.filter((p) => p.id === planId) ?? []);

  return (
    <div className="@container px-4 pb-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {canManage && (
            <Link href={`/pricing-tables/${encodeURIComponent(data.id)}/edit`} className={buttonVariants()}>
              Edit
            </Link>
          )}
          <span className="text-sm text-muted-foreground">Last changed by {tableEditorLabel(data)}</span>
        </div>
        <div className="grid items-start gap-6 @4xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
          <div className="flex w-full max-w-2xl min-w-0 flex-col gap-4">
            <ViewPanel title="Details">
              <Details
                items={[
                  { label: 'Name', value: data.name },
                  { label: 'Button text', value: data.buttonText },
                  { label: 'Theme', value: THEME_NAMES[data.theme] },
                  { label: 'Language', value: LANGUAGE_NAMES[data.language] },
                  {
                    label: 'Main colour',
                    value: (
                      <span className="inline-flex items-center gap-2">
                        <span aria-hidden className="inline-block size-4 rounded-full border" style={{ backgroundColor: data.mainColor }} />
                        <code className="uppercase">{data.mainColor}</code>
                      </span>
                    ),
                  },
                ]}
              />
            </ViewPanel>
            <ViewPanel title="Pricing Plans">
              <ol aria-label="Card order" className="flex flex-col divide-y rounded-lg border">
                {chosen.map((plan, i) => (
                  <li key={plan.id} className="flex min-h-control flex-wrap items-center gap-3 px-3 py-2 text-sm">
                    <span className="w-4 text-muted-foreground tabular-nums">{i + 1}.</span>
                    <Link
                      href={`/pricing-plans/${encodeURIComponent(plan.id)}`}
                      className="min-w-0 flex-1 font-medium wrap-anywhere underline-offset-4 hover:underline"
                    >
                      {plan.name}
                    </Link>
                    {plan.id === data.recommendedPlanId && <Badge>Recommended</Badge>}
                    {plan.status === 'ARCHIVED' && <Badge variant="secondary">Archived</Badge>}
                    <span className="tabular-nums">{formatMoney(plan.amount)}</span>
                  </li>
                ))}
              </ol>
            </ViewPanel>
            <PricingTableSnippet pricingTableId={data.id} />
          </div>
          <div className={`${panelClass} flex w-full max-w-3xl min-w-0 flex-col gap-4 @4xl:sticky @4xl:top-4 @4xl:max-h-[calc(100svh-2rem)] @4xl:overflow-y-auto`}>
            <h2 className="text-base font-semibold">Preview</h2>
            <PricingTablePreview look={data} plans={chosen} recommendedPlanId={data.recommendedPlanId} />
          </div>
        </div>
      </div>
    </div>
  );
}
