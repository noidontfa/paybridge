'use client';

import { PricingTableCards, type PriceCardLook } from '@paybridge/price-card';
import type { PricingPlan } from '@/features/pricing-plans/api';
import { InShadowRoot } from './in-shadow-root';

/**
 * The price cards a Customer sees: the very component the checkout app's SDK
 * draws, in a Shadow DOM so the Console's styles do not change it. A preview
 * buys nothing, and which PaymentGateways are enabled is decided when the page
 * loads, so archived Pricing Plans alone are shown as not buyable.
 */
export function PricingTablePreview({
  look,
  plans,
  recommendedPlanId,
}: {
  look: PriceCardLook;
  plans: readonly PricingPlan[];
  recommendedPlanId: string | null;
}) {
  return (
    <section aria-label="Preview" data-theme={look.theme}>
      {plans.length === 0 ? (
        <p className="flex min-h-48 items-center justify-center text-center text-sm text-muted-foreground">
          Pick a Pricing Plan to see its card.
        </p>
      ) : (
        <InShadowRoot>
          <PricingTableCards
            look={look}
            plans={plans.map((plan) => ({
              ...plan,
              recommended: plan.id === recommendedPlanId,
              buyable: plan.status === 'ACTIVE',
            }))}
          />
        </InShadowRoot>
      )}
    </section>
  );
}
