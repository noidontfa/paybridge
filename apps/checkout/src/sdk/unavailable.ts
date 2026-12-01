export const LOG_PREFIX = '[PayBridge]';

/** Extra help for reasons a developer may not guess from the code alone. */
const HINTS: Readonly<Record<string, string>> = {
  PRICING_TABLE_MODE_MISMATCH:
    'The Publishable Key and the Pricing Table are in different Modes (Test and Live). ' +
    'Use a pb_pk_test_ key with a Test Pricing Table, and a pb_pk_live_ key with a Live one ' +
    '(copy the Test Pricing Table to Live in the Console first).',
};

/** The browser-console line the snippet writes when nothing can be sold. */
export function unavailableMessage(reason: string): string {
  const line = `${LOG_PREFIX} Payment is not available right now. Reason: ${reason}`;
  const hint = HINTS[reason];
  return hint ? `${line}. ${hint}` : line;
}
