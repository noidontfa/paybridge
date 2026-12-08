import { PricingTableCards } from '@paybridge/price-card';
import { SHADOW_TOKENS_CSS } from '@paybridge/price-card/shadow-tokens';
import { render } from 'preact';
import type { PricingTable, PricingTablePlan } from '../shared/api.js';
import { strings, type Language } from '../shared/i18n.js';
import MESSAGE_CSS from './message.css';

// What is drawn where the snippet is, inside its Shadow DOM: the Pricing
// Table's price cards (the card the Console's preview draws too), or the
// message that nothing can be sold.

export function drawCards(
  shadow: ShadowRoot,
  table: PricingTable,
  onChoose: (plan: PricingTablePlan) => void,
): void {
  render(
    <PricingTableCards look={table} plans={table.plans} onChoose={onChoose} />,
    shadow,
  );
}

/** "Payment is not available right now", when the table cannot be shown. */
export function drawUnavailable(shadow: ShadowRoot, language: Language): void {
  render(
    <>
      <style>{SHADOW_TOKENS_CSS + MESSAGE_CSS}</style>
      <div className="pb-root">
        <p className="pb-message" role="status">
          {strings(language).unavailable}
        </p>
      </div>
    </>,
    shadow,
  );
}
