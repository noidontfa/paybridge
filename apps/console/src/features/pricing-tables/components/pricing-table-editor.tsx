'use client';

import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState, type ReactNode } from 'react';
import { OptionSelect } from '@/components/shared/option-select';
import { ErrorState, NotFoundState } from '@/components/shared/data-states';
import { fieldClass, FormSection, labelClass } from '@/components/shared/form-section';
import { panelClass } from '@/components/shared/panel';
import { CopyToLive } from '@/features/pricing-plans/components/copy-to-live';
import { PRICING_MANAGE } from '@/features/pricing-plans/components/pricing-plans-screen';
import { Badge } from '@paybridge/ui/components/badge';
import { Button } from '@paybridge/ui/components/button';
import { Input } from '@paybridge/ui/components/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/services/errors';
import type { PricingPlan } from '@/features/pricing-plans/api';
import {
  PRICING_TABLE_LIMITS,
  type PricingTable,
  type PricingTableInput,
  type PricingTableLanguage,
  type PricingTableTheme,
} from '@/features/pricing-tables/api';
import { formatMoney } from '@/utils/format';
import { useCan } from '@/features/auth/hooks/use-operator';
import { usePricingPlans } from '@/features/pricing-plans/hooks/queries';
import {
  useCopyPricingTableToLive,
  useCreatePricingTable,
  useDeletePricingTable,
  usePricingTable,
  useUpdatePricingTable,
} from '@/features/pricing-tables/hooks/queries';
import { PricingTablePreview } from './pricing-table-preview';
import { LANGUAGE_NAMES, tableEditorLabel, THEME_NAMES } from './pricing-tables-screen';

function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error instanceof Error ? error.message : 'Something went wrong'}
    </p>
  );
}

const DEFAULT_LOOK = { mainColor: '#4f46e5', theme: 'light', language: 'vi', buttonText: 'Mua ngay' } as const;

function initialValues(table?: PricingTable): PricingTableInput {
  return {
    name: table?.name ?? '',
    planIds: table?.planIds ?? [],
    recommendedPlanId: table?.recommendedPlanId ?? null,
    mainColor: table?.mainColor ?? DEFAULT_LOOK.mainColor,
    theme: table?.theme ?? DEFAULT_LOOK.theme,
    language: table?.language ?? DEFAULT_LOOK.language,
    buttonText: table?.buttonText ?? DEFAULT_LOOK.buttonText,
  };
}

function move<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/**
 * Every field of a Pricing Table, with a live preview of its cards. Without
 * `pricing:manage` it is read-only.
 */
function PricingTableForm({
  table,
  plans,
  canManage,
  submitLabel,
  pending,
  error,
  status,
  onSubmit,
}: {
  table?: PricingTable;
  plans: readonly PricingPlan[];
  canManage: boolean;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  /** Shown beside the submit button, above the fields. */
  status?: ReactNode;
  onSubmit: (input: PricingTableInput) => void;
}) {
  const id = useId();
  const [values, setValues] = useState(() => initialValues(table));
  const set = <K extends keyof PricingTableInput>(key: K, value: PricingTableInput[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const byId = (id: string) => plans.find((p) => p.id === id);
  const chosen = values.planIds.map(byId).filter((p): p is PricingPlan => p !== undefined);
  const full = values.planIds.length >= PRICING_TABLE_LIMITS.maxPlans;

  const toggle = (id: string, on: boolean) =>
    setValues((v) => {
      const planIds = on ? [...v.planIds, id] : v.planIds.filter((p) => p !== id);
      return { ...v, planIds, recommendedPlanId: planIds.includes(v.recommendedPlanId ?? '') ? v.recommendedPlanId : null };
    });

  return (
    <div className="@container">
      <form
        aria-label="Pricing Table"
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ ...values, name: values.name.trim(), buttonText: values.buttonText.trim() });
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          {canManage && (
            <Button type="submit" disabled={pending}>
              {submitLabel}
            </Button>
          )}
          {status && <div className="flex min-w-48 flex-1 flex-wrap items-center gap-2 text-sm text-muted-foreground">{status}</div>}
        </div>
        <ErrorMessage error={error} />
        <div className="grid items-start gap-6 @4xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
          <fieldset disabled={!canManage} className="flex w-full max-w-2xl min-w-0 flex-col gap-4">
            <FormSection title="Details">
              <div className={fieldClass}>
                <label htmlFor={`${id}-name`} className={labelClass}>
                  Name
                </label>
                <Input
                  id={`${id}-name`}
                  aria-describedby={`${id}-name-hint`}
                  required
                  maxLength={PRICING_TABLE_LIMITS.nameMax}
                  value={values.name}
                  onChange={(e) => set('name', e.target.value)}
                />
                <span id={`${id}-name-hint`} className="text-xs text-muted-foreground">
                  For you only; Customers never see it.
                </span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className={fieldClass}>
                  <label htmlFor={`${id}-theme`} className={labelClass}>
                    Theme
                  </label>
                  <OptionSelect
                    id={`${id}-theme`}
                    className="w-full"
                    value={values.theme}
                    options={Object.entries(THEME_NAMES).map(([value, label]) => ({ value, label }))}
                    onChange={(theme) => set('theme', theme as PricingTableTheme)}
                  />
                </div>
                <div className={fieldClass}>
                  <label htmlFor={`${id}-language`} className={labelClass}>
                    Language
                  </label>
                  <OptionSelect
                    id={`${id}-language`}
                    className="w-full"
                    value={values.language}
                    options={Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ value, label }))}
                    onChange={(language) => set('language', language as PricingTableLanguage)}
                  />
                </div>
                <div className={fieldClass}>
                  <label htmlFor={`${id}-colour`} className={labelClass}>
                    Main colour
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      id={`${id}-colour`}
                      type="color"
                      className="h-control w-14 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1 hover:border-foreground disabled:cursor-not-allowed disabled:opacity-(--disabled-opacity) [&::-moz-color-swatch]:rounded-md [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
                      value={values.mainColor}
                      onChange={(e) => set('mainColor', e.target.value)}
                    />
                    <code className="text-sm text-muted-foreground uppercase">{values.mainColor}</code>
                  </div>
                </div>
                <div className={fieldClass}>
                  <label htmlFor={`${id}-button-text`} className={labelClass}>
                    Button text
                  </label>
                  <Input
                    id={`${id}-button-text`}
                    required
                    maxLength={PRICING_TABLE_LIMITS.buttonTextMax}
                    value={values.buttonText}
                    onChange={(e) => set('buttonText', e.target.value)}
                  />
                </div>
              </div>
            </FormSection>

            <FormSection
              title="Pricing Plans"
              hint="Pick one to three. A Pricing Plan can be shown in several Pricing Tables. Archived ones show as not available."
            >
              {plans.length === 0 ? (
                <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Create a Pricing Plan first.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {plans.map((plan) => {
                    const on = values.planIds.includes(plan.id);
                    return (
                      <label
                        key={plan.id}
                        className="flex min-h-control cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors hover:border-input has-checked:border-primary has-checked:bg-accent has-disabled:cursor-not-allowed has-disabled:opacity-(--disabled-opacity) has-disabled:hover:border-border"
                      >
                        <input type="checkbox" checked={on} disabled={!on && full} onChange={(e) => toggle(plan.id, e.target.checked)} />
                        <span className="min-w-0 flex-1 font-medium wrap-anywhere">{plan.name}</span>
                        {plan.status === 'ARCHIVED' && <Badge variant="secondary">Archived</Badge>}
                        <span className="tabular-nums">{formatMoney(plan.amount)}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {chosen.length > 0 && (
                <fieldset className="flex min-w-0 flex-col gap-2 border-t pt-4">
                  <legend className="float-left w-full text-sm font-medium">Order</legend>
                  <ol aria-label="Card order" className="flex flex-col divide-y rounded-lg border">
                    {chosen.map((plan, i) => (
                      <li key={plan.id} className="flex min-h-control items-center gap-3 px-3 py-1.5 text-sm">
                        <span className="w-4 text-muted-foreground tabular-nums">{i + 1}.</span>
                        <span className="min-w-0 flex-1 wrap-anywhere">{plan.name}</span>
                        {canManage && (
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              aria-label={`Move ${plan.name} left`}
                              disabled={i === 0}
                              onClick={() => set('planIds', move(values.planIds, i, i - 1))}
                            >
                              <ArrowLeftIcon aria-hidden />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              aria-label={`Move ${plan.name} right`}
                              disabled={i === chosen.length - 1}
                              onClick={() => set('planIds', move(values.planIds, i, i + 1))}
                            >
                              <ArrowRightIcon aria-hidden />
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                  <div className={`${fieldClass} mt-2`}>
                    <label htmlFor={`${id}-recommended`} className={labelClass}>
                      Recommended
                    </label>
                    <OptionSelect
                      id={`${id}-recommended`}
                      className="w-full"
                      value={values.recommendedPlanId ?? ''}
                      options={[{ value: '', label: 'None' }, ...chosen.map((plan) => ({ value: plan.id, label: plan.name }))]}
                      onChange={(planId) => set('recommendedPlanId', planId || null)}
                    />
                  </div>
                </fieldset>
              )}
            </FormSection>
          </fieldset>
          <div className={`${panelClass} flex w-full max-w-3xl min-w-0 flex-col gap-4 @4xl:sticky @4xl:top-4 @4xl:max-h-[calc(100svh-2rem)] @4xl:overflow-y-auto`}>
            <h2 className="text-base font-semibold">Preview</h2>
            <PricingTablePreview look={values} plans={chosen} recommendedPlanId={values.recommendedPlanId} />
          </div>
        </div>
      </form>
    </div>
  );
}

function usePlans() {
  const { data, error, isPending, refetch } = usePricingPlans();
  return { plans: data?.items ?? [], error, isPending, refetch };
}

/** Creates a Pricing Table, then opens its view (where its snippet is). */
export function NewPricingTableScreen() {
  const router = useRouter();
  const canManage = useCan(PRICING_MANAGE);
  const create = useCreatePricingTable();
  const { plans, error, isPending, refetch } = usePlans();
  if (!canManage) {
    return (
      <p role="status" className="px-4 pb-4 text-sm text-muted-foreground">
        You do not have permission to manage Pricing Tables. Ask an Organization Admin.
      </p>
    );
  }
  if (isPending && !error) return <Skeleton role="status" aria-label="Loading Pricing Plans" className="mx-4 h-64 rounded-xl" />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  return (
    <div className="px-4 pb-6">
      <PricingTableForm
        plans={plans}
        canManage
        submitLabel="Create Pricing Table"
        pending={create.isPending}
        error={create.error}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: (created) => router.push(`/pricing-tables/${encodeURIComponent(created.id)}`),
          })
        }
      />
    </div>
  );
}

/** Edits one Pricing Table: every field, its preview, copy to Live, and delete. */
export function PricingTableEditorScreen({ id }: { id: string }) {
  const router = useRouter();
  const canManage = useCan(PRICING_MANAGE);
  const { data, error, isPending, refetch } = usePricingTable(id);
  const plans = usePlans();
  const update = useUpdatePricingTable();
  const remove = useDeletePricingTable();
  const copy = useCopyPricingTableToLive();
  const [confirming, setConfirming] = useState(false);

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

  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      <PricingTableForm
        key={data.updatedAt}
        table={data}
        plans={plans.plans}
        canManage={canManage}
        submitLabel="Save changes"
        pending={update.isPending}
        error={update.error}
        status={
          <>
            <span>Last changed by {tableEditorLabel(data)}</span>
            {update.isSuccess && (
              <span role="status" aria-label="Saved" className="text-foreground">
                Saved
              </span>
            )}
          </>
        }
        onSubmit={(input) => update.mutate({ id, input })}
      />
      <div className="@container">
        <div className="flex max-w-2xl flex-col gap-4 @4xl:max-w-xl">
          {canManage && (
            <CopyToLive
              what="Pricing Table"
              note="Its Pricing Plans that have no Live copy yet are copied too, without PaymentGateways that cannot run in Live."
              pending={copy.isPending}
              copied={copy.isSuccess}
              copiedNote={copy.data ? `Embed it with its Live id ${copy.data.id} and a Live Publishable Key.` : undefined}
              error={copy.error}
              onCopy={() => copy.mutate(id)}
            />
          )}
          {canManage && (
            <section aria-label="Delete" className={`${panelClass} flex flex-col gap-3 ring-destructive/40`}>
              {confirming ? (
                <div role="group" aria-label="Delete Pricing Table" className="flex flex-col gap-3">
                  <h2 className="text-base font-semibold">Delete this Pricing Table?</h2>
                  <p className="text-sm">Pages that still embed this Pricing Table will show it as unavailable. This cannot be undone.</p>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="outline" onClick={() => setConfirming(false)}>
                      Keep it
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(id, { onSuccess: () => router.push('/pricing-tables') })}
                    >
                      Delete Pricing Table
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-48 flex-1">
                    <h2 className="text-base font-semibold">Delete</h2>
                    <p className="text-sm text-muted-foreground">Remove this Pricing Table for good.</p>
                  </div>
                  <Button variant="destructive" onClick={() => setConfirming(true)}>
                    Delete…
                  </Button>
                </div>
              )}
              <ErrorMessage error={remove.error} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
