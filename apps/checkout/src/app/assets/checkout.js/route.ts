import { bundle } from '../../../server/bundles';
import { script, SHORT_CACHE } from '../../../server/responses';

export const dynamic = 'force-dynamic';

/** The checkout page's script. */
export function GET(): Response {
  return script(bundle('checkout.js'), SHORT_CACHE);
}
