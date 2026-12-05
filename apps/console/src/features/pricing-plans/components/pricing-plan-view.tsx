'use client';

import { CheckIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { columnClass, columnsClass } from '@/components/shared/columns';
import { ErrorState, NotFoundState } from '@/components/shared/data-states';
import { Details, ViewPanel } from '@/components/shared/view-panel';
import { Badge } from '@paybridge/ui/components/badge';
import { buttonVariants } from '@paybridge/ui/components/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/auth/hooks/use-operator';
import { usePricingPlan } from '@/features/pricing-plans/hooks/queries';
import { ApiError } from '@/services/errors';
import { formatMoney } from '@/utils/format';
import { editorLabel, gatewaysLabel, PRICING_MANAGE } from './pricing-plans-screen';

/** One Pricing Plan, read-only. Those who may manage pricing get "Edit". */
export function PricingPlanViewScreen({ id }: { id: string }) {
  const canManage = useCan(PRICING_MANAGE);
  const { data, error, isPending, refetch } = usePricingPlan(id);

  if (isPending && !error) {
    return <Skeleton role="status" aria-label="Loading Pricing Plan" className="mx-4 h-64 rounded-xl" />;
  }
  if (error) {
    if (error instanceof ApiError && error.isNotFound) {
      return (
        <div className="px-4">
          <NotFoundState title="Pricing Plan not found" description="It may have been deleted, or it belongs to another Organization." />
        </div>
      );
    }
    return <ErrorState error={error} onRetry={() => void refetch()} />;
  }

  return (
    <div className="px-4 pb-6">
      <div className="@container flex max-w-6xl flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {canManage && (
            <Link href={`/pricing-plans/${encodeURIComponent(data.id)}/edit`} className={buttonVariants()}>
              Edit
            </Link>
          )}
          <div className="flex min-w-48 flex-1 flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant={data.status === 'ACTIVE' ? 'default' : 'secondary'}>{data.status === 'ACTIVE' ? 'Active' : 'Archived'}</Badge>
            <span>Last changed by {editorLabel(data)}</span>
          </div>
        </div>

        <div className={columnsClass}>
          <div className={columnClass}>
            <ViewPanel title="Details">
              <Details
                items={[
                  { label: 'Name', value: data.name },
                  { label: 'Amount', value: <span className="tabular-nums">{formatMoney(data.amount)}</span> },
                  { label: 'Description', value: data.description || 'None' },
                ]}
              />
            </ViewPanel>

            <ViewPanel title="Features">
              {data.features.length === 0 ? (
                <p className="text-sm text-muted-foreground">No features listed.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {data.features.map((feature, i) => (
                    <li key={i} className={`flex items-start gap-2 ${feature.included ? '' : 'text-muted-foreground'}`}>
                      {feature.included ? (
                        <CheckIcon aria-label="Included" className="mt-0.5 size-4 shrink-0" />
                      ) : (
                        <XIcon aria-label="Not included" className="mt-0.5 size-4 shrink-0" />
                      )}
                      <span className="min-w-0 wrap-anywhere">{feature.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </ViewPanel>
          </div>
          <div className={columnClass}>
            <ViewPanel title="Checkout">
              <Details
                items={[
                  { label: 'Allowed gateways', value: gatewaysLabel(data.allowedGatewayIds) },
                  { label: 'Payment Expiry', value: `${data.expiryMinutes} minutes` },
                  { label: 'Success URL', value: data.successUrl ?? 'None' },
                  { label: 'Cancel URL', value: data.cancelUrl ?? 'None' },
                ]}
              />
            </ViewPanel>

            <ViewPanel title="Shown in">
              {data.pricingTables.length === 0 ? (
                <p className="text-sm text-muted-foreground">No Pricing Table shows this Pricing Plan.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {data.pricingTables.map((table) => (
                    <li key={table.id}>
                      <Link href={`/pricing-tables/${encodeURIComponent(table.id)}`} className="underline underline-offset-4">
                        {table.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </ViewPanel>
          </div>
        </div>
      </div>
    </div>
  );
}
