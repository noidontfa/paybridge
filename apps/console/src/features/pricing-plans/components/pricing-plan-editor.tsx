'use client';

import { Trash2Icon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState, type ReactNode } from 'react';
import { columnClass, columnsClass } from '@/components/shared/columns';
import { ErrorState, NotFoundState } from '@/components/shared/data-states';
import { fieldClass, FormSection, labelClass } from '@/components/shared/form-section';
import { panelClass } from '@/components/shared/panel';
import { Badge } from '@paybridge/ui/components/badge';
import { Button } from '@paybridge/ui/components/button';
import { Input } from '@paybridge/ui/components/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/services/errors';
import {
  PRICING_PLAN_LIMITS,
  type PricingPlanDetail,
  type PricingPlanFeature,
  type PricingPlanInput,
} from '@/features/pricing-plans/api';
import { useCan } from '@/features/auth/hooks/use-operator';
import { useGatewayOptions } from '@/features/gateways/hooks/queries';
import {
  useArchivePricingPlan,
  useCopyPricingPlanToLive,
  useCreatePricingPlan,
  useDeletePricingPlan,
  usePricingPlan,
  useRestorePricingPlan,
  useUpdatePricingPlan,
} from '@/features/pricing-plans/hooks/queries';
import { CopyToLive } from './copy-to-live';
import { editorLabel, PRICING_MANAGE } from './pricing-plans-screen';

const textareaClass = 'field min-h-24';
const hintClass = 'text-xs text-muted-foreground';

function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error instanceof Error ? error.message : 'Something went wrong'}
    </p>
  );
}

interface FormValues {
  name: string;
  description: string;
  features: PricingPlanFeature[];
  amount: string;
  allowedGatewayIds: string[];
  successUrl: string;
  cancelUrl: string;
  expiryMinutes: string;
}

function initialValues(plan?: PricingPlanDetail): FormValues {
  return {
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    features: plan?.features.map((f) => ({ ...f })) ?? [],
    amount: plan?.amount ?? '',
    allowedGatewayIds: plan?.allowedGatewayIds ?? [],
    successUrl: plan?.successUrl ?? '',
    cancelUrl: plan?.cancelUrl ?? '',
    expiryMinutes: String(plan?.expiryMinutes ?? PRICING_PLAN_LIMITS.expiryDefaultMinutes),
  };
}

function toInput(values: FormValues): PricingPlanInput {
  return {
    name: values.name,
    description: values.description,
    features: values.features,
    amount: values.amount.trim(),
    allowedGatewayIds: values.allowedGatewayIds,
    successUrl: values.successUrl.trim() || null,
    cancelUrl: values.cancelUrl.trim() || null,
    expiryMinutes: Number(values.expiryMinutes),
  };
}

/**
 * Every field of a Pricing Plan. Feature lines are plain text: they are shown
 * as typed and never rendered as HTML. Without `pricing:manage` it is read-only.
 */
function PricingPlanForm({
  plan,
  canManage,
  submitLabel,
  pending,
  error,
  status,
  onSubmit,
}: {
  plan?: PricingPlanDetail;
  canManage: boolean;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  /** Shown beside the submit button, above the fields. */
  status?: ReactNode;
  onSubmit: (input: PricingPlanInput) => void;
}) {
  const id = useId();
  const [values, setValues] = useState(() => initialValues(plan));
  const gateways = useGatewayOptions();
  const gatewayIds = [...new Set([...gateways.map((g) => g.value), ...values.allowedGatewayIds])];
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => setValues((v) => ({ ...v, [key]: value }));
  const setFeature = (index: number, change: Partial<PricingPlanFeature>) =>
    set(
      'features',
      values.features.map((f, i) => (i === index ? { ...f, ...change } : f)),
    );

  return (
    <form
      aria-label="Pricing Plan"
      className="@container flex max-w-6xl min-w-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(toInput(values));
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
      <fieldset disabled={!canManage} className="min-w-0">
        <div className={columnsClass}>
          <div className={columnClass}>
            <FormSection title="Details">
              <div className={fieldClass}>
                <label htmlFor={`${id}-name`} className={labelClass}>
                  Name
                </label>
                <Input
                  id={`${id}-name`}
                  required
                  maxLength={PRICING_PLAN_LIMITS.nameMax}
                  value={values.name}
                  onChange={(e) => set('name', e.target.value)}
                />
              </div>
              <div className={fieldClass}>
                <label htmlFor={`${id}-description`} className={labelClass}>
                  Description
                </label>
                <textarea
                  id={`${id}-description`}
                  className={textareaClass}
                  maxLength={PRICING_PLAN_LIMITS.descriptionMax}
                  value={values.description}
                  onChange={(e) => set('description', e.target.value)}
                />
              </div>
              <div className={fieldClass}>
                <label htmlFor={`${id}-amount`} className={labelClass}>
                  Amount (VND)
                </label>
                <Input
                  id={`${id}-amount`}
                  required
                  inputMode="numeric"
                  placeholder="199000"
                  className="tabular-nums sm:w-60"
                  value={values.amount}
                  onChange={(e) => set('amount', e.target.value)}
                />
              </div>
            </FormSection>

            <FormSection
              title="Features"
              hint={`Plain text, one line each, up to ${PRICING_PLAN_LIMITS.features}. Mark what the Pricing Plan does not include.`}
            >
              {values.features.length > 0 && (
                <div className="flex flex-col gap-2">
                  {values.features.map((feature, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:flex-nowrap">
                      <Input
                        aria-label={`Feature ${i + 1}`}
                        required
                        className="basis-full sm:basis-0 sm:flex-1"
                        maxLength={PRICING_PLAN_LIMITS.featureMax}
                        value={feature.text}
                        onChange={(e) => setFeature(i, { text: e.target.value })}
                      />
                      <label className="flex min-h-control-sm items-center gap-2 text-sm whitespace-nowrap">
                        <input
                          type="checkbox"
                          aria-label={`Included: Feature ${i + 1}`}
                          checked={feature.included}
                          onChange={(e) => setFeature(i, { included: e.target.checked })}
                        />
                        Included
                      </label>
                      {canManage && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          className="ml-auto"
                          aria-label={`Remove feature ${i + 1}`}
                          title="Remove"
                          onClick={() => set('features', values.features.filter((_, j) => j !== i))}
                        >
                          <Trash2Icon aria-hidden />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {canManage && (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={values.features.length >= PRICING_PLAN_LIMITS.features}
                    onClick={() => set('features', [...values.features, { text: '', included: true }])}
                  >
                    Add feature
                  </Button>
                </div>
              )}
            </FormSection>

          </div>
          <div className={columnClass}>
            <FormSection title="Allowed gateways" hint="None checked: every gateway the Organization has enabled.">
              <div className="grid gap-2 sm:grid-cols-2">
                {gatewayIds.map((gatewayId) => (
                  <label
                    key={gatewayId}
                    className="flex min-h-control cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium wrap-anywhere transition-colors hover:border-input has-checked:border-primary has-checked:bg-accent has-disabled:cursor-not-allowed has-disabled:opacity-(--disabled-opacity) has-disabled:hover:border-border"
                  >
                    <input
                      type="checkbox"
                      checked={values.allowedGatewayIds.includes(gatewayId)}
                      onChange={(e) =>
                        set(
                          'allowedGatewayIds',
                          e.target.checked
                            ? [...values.allowedGatewayIds, gatewayId]
                            : values.allowedGatewayIds.filter((g) => g !== gatewayId),
                        )
                      }
                    />
                    {gatewayId}
                  </label>
                ))}
              </div>
            </FormSection>

            <FormSection title="Checkout">
              <div className={fieldClass}>
                <label htmlFor={`${id}-success`} className={labelClass}>
                  Success URL
                </label>
                <Input
                  id={`${id}-success`}
                  type="url"
                  placeholder="https://example.com/thanks"
                  value={values.successUrl}
                  onChange={(e) => set('successUrl', e.target.value)}
                />
              </div>
              <div className={fieldClass}>
                <label htmlFor={`${id}-cancel`} className={labelClass}>
                  Cancel URL
                </label>
                <Input
                  id={`${id}-cancel`}
                  type="url"
                  placeholder="https://example.com/pricing"
                  value={values.cancelUrl}
                  onChange={(e) => set('cancelUrl', e.target.value)}
                />
              </div>
              <div className={fieldClass}>
                <label htmlFor={`${id}-expiry`} className={labelClass}>
                  Payment Expiry (minutes)
                </label>
                <Input
                  id={`${id}-expiry`}
                  aria-describedby={`${id}-expiry-hint`}
                  type="number"
                  required
                  min={PRICING_PLAN_LIMITS.expiryMinMinutes}
                  max={PRICING_PLAN_LIMITS.expiryMaxMinutes}
                  step={1}
                  className="w-40"
                  value={values.expiryMinutes}
                  onChange={(e) => set('expiryMinutes', e.target.value)}
                />
                <span id={`${id}-expiry-hint`} className={hintClass}>
                  From 30 minutes to 24 hours (1440).
                </span>
              </div>
            </FormSection>
          </div>
        </div>
      </fieldset>
    </form>
  );
}

/** One thing that can be done to a Pricing Plan: what it is, and its button. */
function ActionRow({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-48 flex-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

/** Archive (warning about the Pricing Tables that show it first), restore and delete. */
function Lifecycle({ plan }: { plan: PricingPlanDetail }) {
  const router = useRouter();
  const archive = useArchivePricingPlan();
  const restore = useRestorePricingPlan();
  const remove = useDeletePricingPlan();
  const [confirming, setConfirming] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <section aria-label="Status" className={`${panelClass} flex max-w-2xl flex-col gap-4`}>
      {plan.status === 'ACTIVE' ? (
        confirming ? (
          <div role="group" aria-label="Archive Pricing Plan" className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Archive this Pricing Plan?</h2>
            {plan.pricingTables.length > 0 ? (
              <p className="text-sm">
                Shown in {plan.pricingTables.length === 1 ? 'this Pricing Table' : 'these Pricing Tables'}:{' '}
                <strong>{plan.pricingTables.map((t) => t.name).join(', ')}</strong>. Pages that embed{' '}
                {plan.pricingTables.length === 1 ? 'it' : 'them'} will show this Pricing Plan as unavailable.
              </p>
            ) : (
              <p className="text-sm">No Pricing Table shows this Pricing Plan.</p>
            )}
            <p className="text-sm text-muted-foreground">An archived Pricing Plan can no longer be bought. Its Payments keep their history.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirming(false)}>
                Keep it
              </Button>
              <Button
                variant="destructive"
                disabled={archive.isPending}
                onClick={() => archive.mutate(plan.id, { onSuccess: () => setConfirming(false) })}
              >
                Archive Pricing Plan
              </Button>
            </div>
          </div>
        ) : (
          <ActionRow title="Archive" description="Stop selling this Pricing Plan. You can restore it later.">
            <Button variant="outline" onClick={() => setConfirming(true)}>
              Archive…
            </Button>
          </ActionRow>
        )
      ) : (
        <ActionRow title="Restore" description="Put this Pricing Plan back on sale.">
          <Button variant="outline" disabled={restore.isPending} onClick={() => restore.mutate(plan.id)}>
            Restore
          </Button>
        </ActionRow>
      )}
      <div className="border-t pt-4">
        {confirmingDelete ? (
          <div role="group" aria-label="Delete Pricing Plan" className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Delete this Pricing Plan?</h2>
            <p className="text-sm">Only a Pricing Plan that has never been paid for can be deleted. This cannot be undone.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmingDelete(false)}>
                Keep it
              </Button>
              <Button
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => remove.mutate(plan.id, { onSuccess: () => router.push('/pricing-plans') })}
              >
                Delete Pricing Plan
              </Button>
            </div>
          </div>
        ) : (
          <ActionRow title="Delete" description="Only a Pricing Plan that has never been paid for can be deleted.">
            <Button variant="destructive" onClick={() => setConfirmingDelete(true)}>
              Delete…
            </Button>
          </ActionRow>
        )}
      </div>
      <ErrorMessage error={archive.error ?? restore.error ?? remove.error} />
    </section>
  );
}

/** Creates a Pricing Plan, then opens its view. */
export function NewPricingPlanScreen() {
  const router = useRouter();
  const canManage = useCan(PRICING_MANAGE);
  const create = useCreatePricingPlan();
  if (!canManage) {
    return (
      <p role="status" className="px-4 pb-4 text-sm text-muted-foreground">
        You do not have permission to manage Pricing Plans. Ask an Organization Admin.
      </p>
    );
  }
  return (
    <div className="px-4 pb-6">
      <PricingPlanForm
        canManage
        submitLabel="Create Pricing Plan"
        pending={create.isPending}
        error={create.error}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: (created) => router.push(`/pricing-plans/${encodeURIComponent(created.id)}`),
          })
        }
      />
    </div>
  );
}

/** Edits one Pricing Plan: every field editable at any time, and its status. */
export function PricingPlanEditorScreen({ id }: { id: string }) {
  const canManage = useCan(PRICING_MANAGE);
  const { data, error, isPending, refetch } = usePricingPlan(id);
  const update = useUpdatePricingPlan();
  const copy = useCopyPricingPlanToLive();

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
    <div className="flex flex-col gap-4 px-4 pb-6">
      <PricingPlanForm
        key={data.updatedAt}
        plan={data}
        canManage={canManage}
        submitLabel="Save changes"
        pending={update.isPending}
        error={update.error}
        status={
          <>
            <Badge variant={data.status === 'ACTIVE' ? 'default' : 'secondary'}>{data.status === 'ACTIVE' ? 'Active' : 'Archived'}</Badge>
            <span>Last changed by {editorLabel(data)}</span>
            {update.isSuccess && (
              <span role="status" aria-label="Saved" className="text-foreground">
                Saved
              </span>
            )}
          </>
        }
        onSubmit={(input) => update.mutate({ id, input })}
      />
      <div className="@container max-w-6xl">
        <div className={columnsClass}>
          {canManage && (
            <CopyToLive
              what="Pricing Plan"
              note="PaymentGateways that cannot run in Live, like the Test Gateway, are left out."
              pending={copy.isPending}
              copied={copy.isSuccess}
              error={copy.error}
              onCopy={() => copy.mutate(id)}
            />
          )}
          {canManage && <Lifecycle plan={data} />}
        </div>
      </div>
    </div>
  );
}
