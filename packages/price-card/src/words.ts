// The card's own words (the rest is the Organization's text) and its price
// format. Apart from the component, so that pages and server code can share
// them without taking it.

export type Language = 'vi' | 'en';

export const CARD_WORDS = {
  en: {
    unavailable: 'Payment is not available right now',
    recommended: 'Recommended',
    included: 'Included',
    notIncluded: 'Not included',
  },
  vi: {
    unavailable: 'Hiện chưa thể thanh toán',
    recommended: 'Khuyên dùng',
    included: 'Có',
    notIncluded: 'Không có',
  },
} as const satisfies Record<Language, Record<string, string>>;

/** An Amount (decimal string, major unit) in the language's format. */
export function formatAmount(
  amount: string,
  currency: string,
  language: Language,
): string {
  return new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount));
}
