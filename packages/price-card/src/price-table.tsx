import { PRICE_CARD_CSS, SHADOW_TOKENS_CSS } from './styles.generated';
import { CARD_WORDS, formatAmount, type Language } from './words';

// A Pricing Table's price cards, written once: the checkout app's SDK draws
// them with Preact (its React compatibility layer), the Console's preview with
// React, both inside a Shadow DOM. Only the JSX runtime comes from React: no
// hooks, context, refs or portals, so the two have nothing to disagree about
// (ADR 0016). It calls no API.

/** The part of a Pricing Table that gives the cards their look. */
export interface PriceCardLook {
  /** `#rrggbb`; anything else leaves the theme's primary colour. */
  readonly mainColor: string;
  readonly theme: 'light' | 'dark';
  readonly language: Language;
  readonly buttonText: string;
}

/** What a card shows of a Pricing Plan. */
export interface PriceCardPlan {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly features: readonly { readonly text: string; readonly included: boolean }[];
  /** A decimal string, major unit. */
  readonly amount: string;
  readonly currency: string;
  readonly recommended: boolean;
  readonly buyable: boolean;
}

export interface PriceTableProps<P extends PriceCardPlan> {
  readonly look: PriceCardLook;
  /** One card each, in this order. */
  readonly plans: readonly P[];
  /** Left out, nothing can be bought: the buttons do nothing and are not tab stops. */
  readonly onChoose?: ((plan: P) => void) | undefined;
}

export function PriceTable<P extends PriceCardPlan>({ look, plans, onChoose }: PriceTableProps<P>) {
  const words = CARD_WORDS[look.language];
  return (
    <>
      {/* The cards bring their stylesheet, so neither host can draw them with another. */}
      <style>{SHADOW_TOKENS_CSS + PRICE_CARD_CSS}</style>
      <div
        className={look.theme === 'dark' ? 'pb-root dark' : 'pb-root'}
        data-theme={look.theme}
        style={mainColorStyle(look.mainColor)}
      >
        <div className="pb-table">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="pb-card"
              data-plan-id={plan.id}
              data-recommended={plan.recommended ? '' : undefined}
              aria-label={plan.name}
            >
              {plan.recommended && <span className="pb-badge">{words.recommended}</span>}
              <h3 className="pb-name">{plan.name}</h3>
              {plan.description && <p className="pb-description">{plan.description}</p>}
              <p className="pb-price">{formatAmount(plan.amount, plan.currency, look.language)}</p>
              <ul className="pb-features">
                {plan.features.map((feature, index) => (
                  <li key={index} className="pb-feature" data-included={String(feature.included)}>
                    <span className="pb-mark" role="img" aria-label={feature.included ? words.included : words.notIncluded}>
                      {feature.included ? '✓' : '✗'}
                    </span>
                    <span>{feature.text}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="pb-buy"
                disabled={!plan.buyable}
                tabIndex={onChoose ? undefined : -1}
                onClick={() => {
                  if (plan.buyable) onChoose?.(plan);
                }}
              >
                {look.buttonText}
              </button>
              {!plan.buyable && <p className="pb-unavailable">{words.unavailable}</p>}
            </article>
          ))}
        </div>
      </div>
    </>
  );
}

/** The Organization's main colour takes the primary's place; text on it is white. */
export function mainColorStyle(value: string): Record<string, string> | undefined {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? { '--primary': value, '--primary-foreground': '#fff' } : undefined;
}
